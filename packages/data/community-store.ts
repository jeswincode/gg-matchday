import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { ClientSession, Db, MongoClient } from 'mongodb';
import type { ProfilePatch } from '../contracts/identity.ts';
import { InputError } from '../contracts/identity.ts';
import type { CommunityBrand } from '../branding/identity.ts';
import { foundingBrand } from '../branding/identity.ts';
import { foundingCommunityId } from '../../shared/foundingCommunity.js';
import { earthSlot, earthRegion, foundingKingdom, FOUNDING_SLOT, EARTH_MIN_MEMBERS, TERRITORIES_PER_REGION, EARTH_CAPACITY } from '../../shared/earthTerritories.js';

export type Account = { _id: string; firebaseUid: string; globalPlayerId: string; lifetimePassGrantedAt?: Date };
type Profile = { _id: string; customizedName?: true; seededPlayerId?: string } & ProfilePatch;
type Community = {
  _id: string;
  storageLocation: string;
  brand: CommunityBrand;
  visibility: 'private';
  soloSince?: Date | null;
  writeVersion?: number;
  cleanupStartedAt?: Date;
  workspaceLeases?: Record<string, Date>;
  earthKingdom?: { slot: number; version: number; foundedAt: Date };
};
type CreationReceipt = { _id: string; originalName: string; communityId?: string };
type Member = {
  communityId: string;
  accountId: string;
  role: 'owner' | 'admin' | 'staff' | 'captain' | 'member';
  legacyPlayerId?: string;
  sharedLegacyLink?: true;
  administrator?: true;
  admitted?: true;
};
type Player = { _id: string; communityId: string; globalPlayerId?: string; localName?: string };
type Invitation = { _id: string; communityId: string; expiresAt: Date; guestId?: string; recipient?: string; usedBy?: string; revokedAt?: Date };
type JoinRequest = { _id: string; communityId: string; accountId: string; status: 'pending' | 'approved' | 'declined'; requestedAt: Date; decidedAt?: Date };
export { foundingCommunityId };
const managers: Member['role'][] = ['owner', 'admin'];
const soloLifetimeMs = 24 * 60 * 60 * 1000;
const workspaceLeaseMs = 5 * 60 * 1000;
const footballCollections = [
  'memberships', 'communityPlayers', 'joinRequests', 'invitations', 'settings',
  'ownershipAudit', 'matches', 'matchAudit', 'motmVotes',
];

export class AccessError extends Error {}
export class RequestConflict extends Error {}

type Collections = Pick<Db, 'collection'>;
export interface StorageLocation { client: MongoClient; db: Collections }

export function isDuplicateKey(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
}

export class CommunityStore {
  private readonly control: StorageLocation;
  private readonly locations: ReadonlyMap<string, StorageLocation>;
  private readonly initialLocation: string;

  constructor(control: StorageLocation, locations: ReadonlyMap<string, StorageLocation>, initialLocation: string) {
    this.control = control;
    this.locations = locations;
    this.initialLocation = initialLocation;
    if (locations.get(initialLocation)?.client !== control.client) {
      throw new Error('Initial provisioning requires the registry and initial location on one MongoClient.');
    }
  }

  async initialize() {
    const db = this.control.db;
    await Promise.all([
      db.collection<Account>('accounts').createIndex({ firebaseUid: 1 }, { unique: true }),
      db.collection<Account>('accounts').createIndex({ globalPlayerId: 1 }, { unique: true }),
      db.collection<CreationReceipt>('communityCreationRequests').createIndex({ communityId: 1 }),
      db.collection<Community>('communities').createIndex({ 'earthKingdom.slot': 1 }, { unique: true, partialFilterExpression: { 'earthKingdom.slot': { $type: 'number' } } }),
      db.collection<Profile>('globalPlayers').createIndex({ username: 1 }, { unique: true, partialFilterExpression: { username: { $type: 'string' } } }),
      ...Array.from(this.locations.values()).flatMap(({ db: tenantDb }) => [
        tenantDb.collection<Member>('memberships').createIndex({ communityId: 1, accountId: 1 }, { unique: true }),
        tenantDb.collection<Member>('memberships').createIndex({ accountId: 1, communityId: 1 }),
        tenantDb.collection<Member>('memberships').createIndex({ communityId: 1, legacyPlayerId: 1 }, {
          unique: true, partialFilterExpression: { legacyPlayerId: { $type: 'string' } },
        }),
        tenantDb.collection<JoinRequest>('joinRequests').createIndex({ communityId: 1, status: 1, requestedAt: 1, _id: 1 }),
        tenantDb.collection<Player>('communityPlayers').createIndex({ communityId: 1, globalPlayerId: 1 }, { unique: true, partialFilterExpression: { globalPlayerId: { $type: 'string' } } }),
        tenantDb.collection<Invitation>('invitations').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
        tenantDb.collection<Invitation>('invitations').createIndex({ communityId: 1, _id: 1 }),
        tenantDb.collection('matches').createIndex({ communityId: 1, createdAt: -1, _id: -1 }),
        tenantDb.collection('matches').createIndex({ communityId: 1, status: 1, date: 1 }),
        tenantDb.collection('matches').createIndex({ communityId: 1, status: 1, 'ratings.playerId': 1 }),
        tenantDb.collection('motmVotes').createIndex({ communityId: 1, matchId: 1, accountId: 1 }, { unique: true }),
        tenantDb.collection('matches').createIndex({ communityId: 1, status: 1, 'performances.playerId': 1 }),
      ]),
    ]);
    await db.collection<Community>('communities').updateOne({ _id: foundingCommunityId }, {
      $setOnInsert: { storageLocation: this.initialLocation, brand: foundingBrand, visibility: 'private' },
    }, { upsert: true });
  }

  async account(firebaseUid: string, initialProfile: ProfilePatch = {}): Promise<Account> {
    const { client, db } = this.control;
    const accounts = db.collection<Account>('accounts');
    const existing = await accounts.findOne({ firebaseUid });
    if (existing) return existing;
    const account = { _id: randomUUID(), firebaseUid, globalPlayerId: randomUUID() };
    try {
      await client.withSession(session => session.withTransaction(async () => {
        await accounts.insertOne(account, { session });
        await db.collection<Profile>('globalPlayers').insertOne({ _id: account.globalPlayerId, ...initialProfile }, { session });
      }));
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      const concurrent = await accounts.findOne({ firebaseUid });
      if (!concurrent) throw error;
      return concurrent;
    }
    return account;
  }

  async profile(account: Account) {
    return this.control.db.collection<Profile>('globalPlayers').findOne({ _id: account.globalPlayerId });
  }

  async accountBySubject(firebaseUid: string) {
    return this.control.db.collection<Account>('accounts').findOne({ firebaseUid });
  }

  async foundingMembership(account: Account) {
    const { location } = await this.locate(foundingCommunityId);
    return location.db.collection<Member>('memberships').findOne({ communityId: foundingCommunityId, accountId: account._id });
  }

  async syncFounding(account: Account, legacyPlayerId: string | null, admin: boolean, sharedLegacyLink = false) {
    const { location } = await this.locate(foundingCommunityId);
    const members = location.db.collection<Member>('memberships');
    const filter = { communityId: foundingCommunityId, accountId: account._id };
    if (sharedLegacyLink) {
      await members.updateOne(filter, {
        $set: { role: 'member', sharedLegacyLink: true },
        $unset: { legacyPlayerId: '', administrator: '' },
      }, { upsert: true });
      return;
    }
    if (!legacyPlayerId && !admin) {
      await members.deleteOne({ ...filter, admitted: { $ne: true }, $or: [
        { legacyPlayerId: { $exists: true } }, { sharedLegacyLink: true }, { administrator: true },
      ] });
      await members.updateOne({ ...filter, admitted: true, administrator: true }, {
        $set: { role: 'member' }, $unset: { administrator: '' },
      });
      return;
    }
    await location.client.withSession(session => session.withTransaction(async () => {
      const players = location.db.collection<Player>('communityPlayers');
      const existing = await members.findOne(filter, { session });
      if (admin) {
        if (existing?.role !== 'admin') await members.updateOne(filter, {
          $set: { role: 'admin', administrator: true },
        }, { upsert: true, session });
        return;
      }
      if (existing?.legacyPlayerId === legacyPlayerId && existing.role === 'member') return;
      if (existing?.legacyPlayerId && existing.legacyPlayerId !== legacyPlayerId) throw new RequestConflict();
      const legacyPlayer = await players.findOne({ _id: legacyPlayerId!, communityId: foundingCommunityId }, { session });
      if (legacyPlayer?.globalPlayerId && legacyPlayer.globalPlayerId !== account.globalPlayerId) throw new RequestConflict();
      await players.updateOne({ _id: legacyPlayerId!, communityId: foundingCommunityId }, {
        $setOnInsert: { globalPlayerId: account.globalPlayerId },
      }, { upsert: true, session });
      await members.updateOne(filter, {
        $set: { legacyPlayerId: legacyPlayerId!, role: 'member' },
        $unset: { administrator: '', sharedLegacyLink: '' },
      }, { upsert: true, session });
    }));
  }

  async seedLinkedName(account: Account, playerId: string, displayName: string) {
    await this.control.db.collection<Profile>('globalPlayers').updateOne({
      _id: account.globalPlayerId, customizedName: { $ne: true }, seededPlayerId: { $exists: false },
    }, { $set: { displayName, seededPlayerId: playerId } });
  }

  async updateProfile(account: Account, patch: ProfilePatch, session?: ClientSession) {
    return this.control.db.collection<Profile>('globalPlayers').findOneAndUpdate(
      { _id: account.globalPlayerId }, { $set: { ...patch, ...(patch.displayName ? { customizedName: true } : {}) } },
      { returnDocument: 'after', session },
    );
  }

  async createCommunity(account: Account, brand: Community['brand'], requestKey: string) {
    const receiptId = createHash('sha256').update(account._id + '/' + requestKey).digest('hex');
    // The request key is idempotent while its community exists. A replay after
    // cleanup gets a new namespace, so a retried purge cannot touch it.
    const id = randomBytes(32).toString('hex');
    const location = this.locations.get(this.initialLocation)!;
    const communities = this.control.db.collection<Community>('communities');
    const community: Community = {
      _id: id, storageLocation: this.initialLocation, brand, visibility: 'private', soloSince: new Date(),
    };
    const receipts = this.control.db.collection<CreationReceipt>('communityCreationRequests');
    const member: Member = { communityId: id, accountId: account._id, role: 'owner' };
    const player: Player = { _id: randomUUID(), communityId: id, globalPlayerId: account.globalPlayerId };
    try {
      await this.control.client.withSession(session => session.withTransaction(async () => {
        await communities.insertOne(community, { session });
        await location.db.collection<Member>('memberships').insertOne(member, { session });
        await location.db.collection<Player>('communityPlayers').insertOne(player, { session });
        await receipts.insertOne({ _id: receiptId, communityId: id, originalName: brand.name }, { session });
      }));
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      const receipt = await receipts.findOne({ _id: receiptId });
      if (!receipt || receipt.originalName !== brand.name) throw new RequestConflict();
      return this.openCommunity(account, receipt.communityId ?? receipt._id);
    }
    return { id, brand, visibility: community.visibility, role: member.role, playerId: player._id };
  }

  private async locate(communityId: string) {
    const community = await this.control.db.collection<Community>('communities')
      .findOne({ _id: communityId, cleanupStartedAt: { $exists: false } });
    if (!community) throw new AccessError();
    const location = this.locations.get(community.storageLocation);
    if (!location) throw new Error('Community storage is unavailable.');
    return { community, location };
  }

  async lockActiveCommunity(communityId: string, session: ClientSession) {
    if (communityId === foundingCommunityId) return true;
    const result = await this.control.db.collection<Community>('communities').updateOne(
      { _id: communityId, cleanupStartedAt: { $exists: false } },
      { $inc: { writeVersion: 1 } }, { session },
    );
    return result.matchedCount === 1;
  }

  private async requireActiveCommunity(communityId: string, session: ClientSession) {
    if (!await this.lockActiveCommunity(communityId, session)) throw new AccessError();
  }

  async acquireWorkspaceLease(communityId: string) {
    const communities = this.control.db.collection<Community>('communities');
    const key = randomUUID();
    const path = 'workspaceLeases.' + key;
    const now = new Date();
    const lease = await communities.updateOne({ _id: communityId, cleanupStartedAt: { $exists: false } }, [
      { $set: { workspaceLeases: { $arrayToObject: { $concatArrays: [
        { $filter: {
          input: { $objectToArray: { $ifNull: ['$workspaceLeases', {}] } },
          as: 'lease', cond: { $gt: ['$$lease.v', now] },
        } },
        [{ k: key, v: new Date(now.getTime() + workspaceLeaseMs) }],
      ] } } } },
    ]);
    if (!lease.matchedCount) throw new AccessError();

    const heartbeat = setInterval(() => {
      const refreshed = new Date();
      void communities.updateOne(
        { _id: communityId, [path]: { $gt: refreshed } },
        { $max: { [path]: new Date(refreshed.getTime() + workspaceLeaseMs) } },
      ).catch(() => console.error('Community workspace lease could not be renewed.'));
    }, workspaceLeaseMs / 5);
    heartbeat.unref();
    return async (finished = true) => {
      clearInterval(heartbeat);
      if (finished) await communities.updateOne({ _id: communityId, [path]: { $exists: true } }, { $unset: { [path]: '' } });
    };
  }

  async sweepSoloCommunities(purgeWorkspace: (communityId: string) => Promise<void>, now = new Date()) {
    const { client, db } = this.control;
    const communities = db.collection<Community>('communities');
    const cutoff = new Date(now.getTime() - soloLifetimeMs);
    let removed = 0;
    for await (const { _id } of communities.find({ _id: { $ne: foundingCommunityId } }, { projection: { _id: 1 } })) {
      if (!/^[a-f0-9]{64}$/.test(_id)) continue;
      try {
        const ready = await client.withSession(session => session.withTransaction(async () => {
          const community = await communities.findOne({ _id }, { session });
          if (!community) return null;
          const location = this.locations.get(community.storageLocation);
          if (!location || location.client !== client) throw new Error('Community cleanup storage is unavailable.');
          if (!community.cleanupStartedAt) {
            const members = await location.db.collection<Member>('memberships')
              .find({ communityId: _id }, { session, projection: { _id: 1 } }).limit(2).toArray();
            if (members.length !== 1) {
              if (community.soloSince !== null) await communities.updateOne({ _id }, { $set: { soloSince: null } }, { session });
              return null;
            }
            if (!community.soloSince) {
              // Older memberships have no timestamp. Start from the first verified observation.
              await communities.updateOne({ _id }, { $set: { soloSince: now } }, { session });
              return null;
            }
            if (community.soloSince > cutoff) return null;
            await communities.updateOne({ _id }, { $set: { cleanupStartedAt: now } }, { session });
          }
          if (Object.values(community.workspaceLeases ?? {}).some(expires => expires > now)) return null;
          return community.storageLocation;
        }));
        if (!ready) continue;

        // Namespace removal spans physical databases. Keep the community hidden
        // until every deletion succeeds so an interrupted sweep can safely retry.
        await purgeWorkspace(_id);
        const location = this.locations.get(ready)!;
        removed += await client.withSession(session => session.withTransaction(async () => {
          const outcome = await communities.deleteOne({ _id, cleanupStartedAt: { $exists: true } }, { session });
          if (!outcome.deletedCount) return 0;
          for (const name of footballCollections) {
            await location.db.collection(name).deleteMany({ communityId: _id }, { session });
          }
          await db.collection<{ _id: string }>('workspaceActivity').deleteOne({ _id }, { session });
          await db.collection<CreationReceipt>('communityCreationRequests').deleteMany(
            { $or: [{ _id }, { communityId: _id }] }, { session },
          );
          return 1;
        }));
      } catch (error) {
        console.error('Could not clean up a retired community.', {
          errorName: error instanceof Error ? error.name : 'Error',
          code: typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined,
        });
      }
    }
    return removed;
  }

  async openCommunity(account: Account, communityId: string) {
    const { community, location } = await this.locate(communityId);
    const member = await location.db.collection<Member>('memberships').findOne({ communityId, accountId: account._id });
    if (!member) throw new AccessError();
    const player = await location.db.collection<Player>('communityPlayers').findOne({ communityId, globalPlayerId: account.globalPlayerId });
    const settings = await location.db.collection<{ _id: string; communityId: string; brand: CommunityBrand }>('settings').findOne({ _id: communityId, communityId });
    return { id: communityId, brand: settings?.brand ?? community.brand, visibility: community.visibility, role: member.role, playerId: player?._id ?? null };
  }

  async directory(account: Account, after: string) {
    const pages = await Promise.all(Array.from(this.locations.values(), ({ db }) =>
      db.collection<Member>('memberships').find({ accountId: account._id, communityId: { $gt: after } })
        .sort({ communityId: 1 }).limit(26).project<{ communityId: string }>({ communityId: 1 }).toArray()));
    const ids = [...new Set(pages.flat().map(row => row.communityId))].sort();
    const entries = await Promise.all(ids.slice(0, 25).map(async id => {
      try { return await this.openCommunity(account, id); }
      catch (error) { if (error instanceof AccessError) return null; throw error; }
    }));
    return { items: entries.filter(Boolean), next: ids.length > 25 ? ids[24] : null };
  }

  // Earth addresses live in the same authoritative community record. A unique
  // slot index prevents overlapping kingdoms across API instances; cleanup
  // hides a retiring community immediately and frees its address only when
  // the existing retention transaction deletes the community itself.
  async worldKingdom(communityId: string) {
    if (communityId === foundingCommunityId) return foundingKingdom;
    const { community } = await this.locate(communityId);
    return community.earthKingdom ? earthSlot(community.earthKingdom.slot) : null;
  }

  async kingdomStatus(account: Account, communityId: string) {
    // The founding route is already authenticated by the legacy workspace gate.
    if (communityId === foundingCommunityId) return { home: { ...foundingKingdom, id: foundingCommunityId, name: foundingBrand.name }, canFound: false, eligible: true };
    const current = await this.openCommunity(account, communityId);
    const kingdom = await this.worldKingdom(communityId);
    if (kingdom) return { home: { ...kingdom, id: current.id, name: current.brand.name }, canFound: false, eligible: true };
    const { location } = await this.locate(communityId);
    const members = await location.db.collection<Member>('memberships')
      .find({ communityId }, { projection: { accountId: 1 } }).limit(EARTH_MIN_MEMBERS).toArray();
    const eligible = members.length >= EARTH_MIN_MEMBERS;
    return {
      home: null, eligible, canFound: eligible && managers.includes(current.role),
      minimumMembers: EARTH_MIN_MEMBERS,
    };
  }

  async foundKingdom(account: Account, communityId: string, slot: number) {
    const site = earthSlot(slot);
    if (!site || slot === FOUNDING_SLOT || communityId === foundingCommunityId) throw new InputError('Choose an available territory.');
    try {
      return await this.within(account, communityId, managers, async (db, session) => {
        const communities = this.control.db.collection<Community>('communities');
        const community = await communities.findOne({ _id: communityId, cleanupStartedAt: { $exists: false } }, { session });
        if (!community) throw new AccessError();
        if (community.earthKingdom) return earthSlot(community.earthKingdom.slot);
        const members = await db.collection<Member>('memberships').find({ communityId }, {
          session, projection: { accountId: 1 },
        }).limit(EARTH_MIN_MEMBERS).toArray();
        // Membership rows are created only by community creation, approved
        // join requests or redeemed invitations, never by pending requests.
        if (new Set(members.map(member => member.accountId)).size < EARTH_MIN_MEMBERS)
          throw new InputError('At least two approved community members are needed to found a kingdom.');
        const occupied = await communities.findOne({ 'earthKingdom.slot': slot }, { session, projection: { _id: 1 } });
        if (occupied) throw new RequestConflict();
        const assigned = await communities.updateOne({ _id: communityId, earthKingdom: { $exists: false }, cleanupStartedAt: { $exists: false } }, {
          $set: { earthKingdom: { slot, version: site.version, foundedAt: new Date() } },
        }, { session });
        if (!assigned.modifiedCount) throw new RequestConflict();
        return site;
      }, true);
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      // A simultaneous claim for the same site must lose, while retries of a
      // successful claim are idempotent and return the original address.
      const current = await this.worldKingdom(communityId);
      if (current) return current;
      throw new RequestConflict();
    }
  }

  async kingdomAtlas(account: Account, communityId: string, region?: number) {
    const status = await this.kingdomStatus(account, communityId);
    const communities = this.control.db.collection<Community>('communities');
    const allocated = { 'earthKingdom.slot': { $gte: 1, $lt: EARTH_CAPACITY }, cleanupStartedAt: { $exists: false } };
    const groups = await communities.aggregate<{ _id: number; count: number; firstSlot: number }>([
      { $match: allocated },
      { $group: { _id: { $floor: { $divide: ['$earthKingdom.slot', TERRITORIES_PER_REGION] } }, count: { $sum: 1 }, firstSlot: { $min: '$earthKingdom.slot' } } },
    ]).toArray();
    const counts = new Map(groups.map(group => [group._id, group.count]));
    counts.set(0, (counts.get(0) ?? 0) + 1);
    const sample = new Map(groups.map(group => [group._id, group.firstSlot]));
    sample.set(0, FOUNDING_SLOT);
    const regions = [...counts].map(([index, count]) => ({
      ...earthRegion(index), count,
      markerTerrain: count === 1 ? earthSlot(sample.get(index)!)?.terrain : undefined,
    }));
    if (region === undefined) return { ...status, regions, kingdoms: [], reservedSlots: [] };
    if (!earthRegion(region)) throw new InputError('Choose a valid region.');
    const start = region * TERRITORIES_PER_REGION;
    // No community identifiers, names or membership data for outsiders:
    // the natural map shows a real occupied kingdom without exposing a private workspace.
    const rows = await communities.find({
      ...allocated, 'earthKingdom.slot': { $gte: Math.max(1, start), $lt: start + TERRITORIES_PER_REGION },
    }, { projection: { _id: 1, earthKingdom: 1 } }).limit(TERRITORIES_PER_REGION).toArray();
    const kingdoms = await Promise.all(rows.map(async row => {
      const site = earthSlot(row.earthKingdom!.slot);
      try {
        const member = await this.openCommunity(account, row._id);
        return { ...site, id: member.id, name: member.brand.name, accessible: true };
      } catch (error) {
        if (!(error instanceof AccessError)) throw error;
        return { ...site, accessible: false };
      }
    }));
    if (region === 0 && communityId === foundingCommunityId) {
      kingdoms.push({ ...foundingKingdom, id: foundingCommunityId, name: foundingBrand.name, accessible: true });
    } else if (region === 0) {
      try {
        const member = await this.openCommunity(account, foundingCommunityId);
        kingdoms.push({ ...foundingKingdom, id: member.id, name: member.brand.name, accessible: true });
      } catch (error) {
        if (!(error instanceof AccessError)) throw error;
        kingdoms.push({ ...foundingKingdom, accessible: false } as typeof kingdoms[number]);
      }
    }
    const retiring = await communities.find({
      cleanupStartedAt: { $exists: true },
      'earthKingdom.slot': { $gte: start, $lt: start + TERRITORIES_PER_REGION },
    }, { projection: { earthKingdom: 1 } }).limit(TERRITORIES_PER_REGION).toArray();
    return { ...status, regions, kingdoms, reservedSlots: retiring.map(row => row.earthKingdom!.slot) };
  }

  async within<T>(account: Account, communityId: string, roles: Member['role'][] | null,
    operation: (db: Collections, session: ClientSession, member: Member) => Promise<T>, writes = false): Promise<T> {
    const { location } = await this.locate(communityId);
    return location.client.withSession(session => session.withTransaction(async () => {
      const member = await location.db.collection<Member>('memberships').findOne({ communityId, accountId: account._id }, { session });
      if (!member || (roles && !roles.includes(member.role))) throw new AccessError();
      if (writes) await this.requireActiveCommunity(communityId, session);
      return operation(location.db, session, member);
    }, { readConcern: { level: 'snapshot' } }));
  }

  async askToJoin(account: Account, communityId: string) {
    const { community, location } = await this.locate(communityId);
    const _id = createHash('sha256').update(communityId + '/' + account._id).digest('hex');
    return location.client.withSession(session => session.withTransaction(async () => {
      const member = await location.db.collection<Member>('memberships').findOne({ communityId, accountId: account._id }, { session });
      if (member) return { name: community.brand.name, status: 'approved' };
      await this.requireActiveCommunity(communityId, session);
      const item = await location.db.collection<JoinRequest>('joinRequests').findOneAndUpdate({ _id, communityId }, {
        $setOnInsert: { communityId, accountId: account._id, status: 'pending', requestedAt: new Date() },
      }, { upsert: true, returnDocument: 'after', session });
      return { name: community.brand.name, status: item!.status };
    }));
  }

  async joinRequests(account: Account, communityId: string) {
    return this.within(account, communityId, managers, async (db, session) => {
      const rows = await db.collection<JoinRequest>('joinRequests').find({ communityId, status: 'pending' }, { session })
        .sort({ requestedAt: 1, _id: 1 }).limit(50).toArray();
      const accounts = await this.control.db.collection<Account>('accounts').find({ _id: { $in: rows.map(row => row.accountId) } }, { session }).toArray();
      const profiles = await this.control.db.collection<Profile>('globalPlayers').find({ _id: { $in: accounts.map(row => row.globalPlayerId) } }, { session }).toArray();
      const names = new Map(profiles.map(profile => [profile._id, profile.displayName || profile.username || 'Player']));
      const playerIds = new Map(accounts.map(profile => [profile._id, profile.globalPlayerId]));
      return rows.map(row => ({ id: row._id, name: names.get(playerIds.get(row.accountId) ?? '') ?? 'Player', requestedAt: row.requestedAt }));
    });
  }

  async decideJoinRequest(account: Account, communityId: string, requestId: string, approve: boolean) {
    return this.within(account, communityId, managers, async (db, session) => {
      const requests = db.collection<JoinRequest>('joinRequests');
      const request = await requests.findOne({ _id: requestId, communityId }, { session });
      if (!request) throw new AccessError();
      const status = approve ? 'approved' : 'declined';
      if (request.status !== status && request.status !== 'pending') throw new RequestConflict();
      const target = approve ? await this.control.db.collection<Account>('accounts').findOne({ _id: request.accountId }, { session }) : null;
      if (approve && !target) throw new AccessError();
      if (request.status === status) return { status, target };
      if (target) await this.addMember(db, session, target, communityId);
      await requests.updateOne({ _id: requestId, communityId, status: 'pending' }, {
        $set: { status, decidedAt: new Date() },
      }, { session });
      return { status, target };
    }, true);
  }

  private async addMember(db: Collections, session: ClientSession, account: Account, communityId: string) {
    await db.collection<Member>('memberships').updateOne({ communityId, accountId: account._id }, {
      $setOnInsert: { role: 'member' }, $set: { admitted: true },
    }, { session, upsert: true });
    if (communityId !== foundingCommunityId) {
      const memberCount = await db.collection<Member>('memberships').find({ communityId }, {
        session, projection: { _id: 1 },
      }).limit(2).toArray();
      if (memberCount.length === 2) {
        await this.control.db.collection<Community>('communities').updateOne(
          { _id: communityId }, { $set: { soloSince: null } }, { session },
        );
      }
      await db.collection<Player>('communityPlayers').updateOne({ communityId, globalPlayerId: account.globalPlayerId }, {
        $setOnInsert: { _id: randomUUID() },
      }, { session, upsert: true });
    }
  }

  async roster(account: Account, communityId: string, after: string) {
    return this.within(account, communityId, null, async (db, session) => {
      const rows = await db.collection<Player>('communityPlayers').find({
        communityId, globalPlayerId: { $type: 'string' }, _id: { $gt: after },
      }, { session }).sort({ _id: 1 }).limit(51).toArray();
      const page = rows.slice(0, 50);
      const profiles = await this.control.db.collection<Profile>('globalPlayers').find({ _id: { $in: page.flatMap(p => p.globalPlayerId ? [p.globalPlayerId] : []) } })
        .project<Profile>({ displayName: 1, username: 1 }).toArray();
      const names = new Map(profiles.map(p => [p._id, p.displayName || p.username]));
      const accounts = await this.control.db.collection<Account>('accounts').find({ globalPlayerId: { $in: profiles.map(p => p._id) } }).project<Account>({ globalPlayerId: 1 }).toArray();
      const members = await db.collection<Member>('memberships').find({ communityId, accountId: { $in: accounts.map(a => a._id) } }, { session }).toArray();
      const roles = new Map(members.map(m => [m.accountId, m.role]));
      const playerRoles = new Map(accounts.map(a => [a.globalPlayerId, roles.get(a._id)]));
      const items = page.flatMap(player => {
        const role = playerRoles.get(player.globalPlayerId ?? '');
        return role ? [{ id: player._id, name: names.get(player.globalPlayerId ?? '') || 'Player', guest: false, role }] : [];
      });
      return { items, next: rows.length > 50 ? page[49]._id : null };
    });
  }

  async invite(account: Account, communityId: string, recipientUsername?: string) {
    const { location } = await this.locate(communityId);
    const token = randomBytes(32).toString('base64url');
    const invitation: Invitation = {
      _id: createHash('sha256').update(token).digest('hex'), communityId,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    };
    await location.client.withSession(session => session.withTransaction(async () => {
      const manager = await location.db.collection<Member>('memberships').findOne({
        communityId, accountId: account._id, role: { $in: ['owner', 'admin'] },
      }, { session });
      if (!manager) throw new AccessError();
      await this.requireActiveCommunity(communityId, session);
      if (recipientUsername) {
        const profile = await this.control.db.collection<Profile>('globalPlayers').findOne({ username: recipientUsername }, { session });
        if (!profile?.displayName) throw new InputError('That Ballers ID does not match a completed profile.');
        invitation.recipient = profile._id;
      }
      await location.db.collection<Invitation>('invitations').insertOne(invitation, { session });
      await location.db.collection('ownershipAudit').insertOne({
        communityId, actor: account._id, action: 'invitation-issued',
        recipient: invitation.recipient ?? null, at: new Date(),
      }, { session });
    }));
    return { token, expiresAt: invitation.expiresAt };
  }

  async redeem(account: Account, communityId: string, token: string) {
    const { location } = await this.locate(communityId);
    const digest = createHash('sha256').update(token).digest('hex');
    await location.client.withSession(session => session.withTransaction(async () => {
      const invitations = location.db.collection<Invitation>('invitations');
      const invitation = await invitations.findOne({ _id: digest, communityId, revokedAt: { $exists:false }, expiresAt: { $gt: new Date() } }, { session });
      if (!invitation || (invitation.recipient && invitation.recipient !== account.globalPlayerId)) throw new AccessError();
      if (invitation.usedBy) {
        if (invitation.usedBy !== account._id) throw new AccessError();
        return;
      }
      await this.requireActiveCommunity(communityId, session);
      const players = location.db.collection<Player>('communityPlayers');
      const owned = await players.findOne({ communityId, globalPlayerId: account.globalPlayerId }, { session });
      if (invitation.guestId) {
        if (owned && owned._id !== invitation.guestId) throw new RequestConflict();
        const bound = await players.updateOne({ _id: invitation.guestId, communityId, globalPlayerId: { $exists: false } },
          { $set: { globalPlayerId: account.globalPlayerId } }, { session });
        if (bound.modifiedCount !== 1) throw new RequestConflict();
      }
      await this.addMember(location.db, session, account, communityId);
      await location.db.collection<JoinRequest>('joinRequests').updateOne({ communityId, accountId: account._id, status: 'pending' }, {
        $set: { status: 'approved', decidedAt: new Date() },
      }, { session });
      await invitations.updateOne({ _id: digest, communityId }, { $set: { usedBy: account._id } }, { session });
      await location.db.collection('ownershipAudit').insertOne({
        communityId, actor: account._id, action: invitation.guestId ? 'guest-claimed' : 'invitation-redeemed',
        playerId: invitation.guestId ?? null, at: new Date(),
      }, { session });
    }));
    return this.openCommunity(account, communityId);
  }
}
