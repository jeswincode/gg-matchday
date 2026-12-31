import { useWorkspaceBrand } from "../communities/WorkspaceBrand.jsx";
import {useEffect, useLayoutEffect, useRef, useState} from "react";
import {formatDate} from "../../lib/date";
import {invalidateResources} from "../../lib/api";
import useResource from "../../components/useResource";
import Modal from "../../components/Modal";
import PlayerStyles from "../../components/PlayerStyles";
import ProfileInsights, { RecentPlayerMatches } from "./ProfileInsights";
import BallersAvatar from "../ballers/BallersAvatar";
import MobileSegments from "../ballers/MobileSegments";
import PlayerSeasonSnapshot from "./PlayerSeasonSnapshot";
import AdminPreferredPositions from "../../components/AdminPreferredPositions";
import "./player-workspace.css";
import "./mobile-profile-dossier.css";
import { DossierAttributes } from "./MobileProfileDossier";
import { matchdayUrl } from "../../lib/matchdayRoutes";

function AttributeRadar({ values, overall }) {
  const keys = ["pace", "shooting", "passing", "dribbling", "defending", "physical"];
  const numbers = keys.map(key => values?.[key]);
  if (!numbers.every(Number.isFinite)) return null;
  const point = (scale, index) => {
    const angle = (index / keys.length) * Math.PI * 2 - Math.PI / 2;
    return [80 + Math.cos(angle) * 47 * scale, 80 + Math.sin(angle) * 47 * scale];
  };
  const points = scales => scales.map((scale, index) => point(scale, index).join(",")).join(" ");
  return <div className="ballers-radar-panel">
    <svg className="ballers-attribute-radar" viewBox="0 0 160 160" aria-hidden="true">
      {[.25, .5, .75, 1].map(scale => <polygon key={scale} points={points(keys.map(() => scale))} />)}
      <polygon className="ballers-radar-values" points={points(numbers.map(number => Math.max(0, Math.min(99, number)) / 99))} />
      {keys.map((key, index) => {
        const [x, y] = point(1.26, index);
        return <text key={key} x={x} y={y} textAnchor="middle" dominantBaseline="central">{key}</text>;
      })}
    </svg>
    <div className="ballers-radar-ovr" aria-hidden="true"><strong>{overall ?? "—"}</strong><small>OVR</small></div>
  </div>;
}

function PlayerCard({ player, attributes, onShare }) {
  const brand = useWorkspaceBrand();
  const labels = [["pace","PACE"],["shooting","SHOOTING"],["passing","PASSING"],["dribbling","DRIBBLING"],["defending","DEFENDING"],["physical","PHYSICAL"]];
  return (
    <section className="card gg-player-card">
      <div className="gg-player-card-top">
        <div><p className="eyebrow">{brand.monogram} PLAYER CARD</p><h3>{player.name}</h3><span>{attributes?.position || player.position || "PLAYER"} · {attributes?.sampleStage || "unrated"}</span></div>
        <div className="gg-player-card-ovr"><strong>{attributes?.ovr ?? "—"}</strong><span>OVR</span></div>
      </div>
      <div className="gg-player-card-attrs">{labels.map(([key,label]) => <div key={key}><span>{label}</span><strong>{attributes?.attributes?.[key] ?? "—"}</strong></div>)}</div>
      <div className="gg-player-card-footer"><span>{attributes?.evidence?.matchesAnalyzed ?? 0} Match Record matches analyzed</span><button type="button" className="secondary-button" onClick={onShare}>Share Card</button></div>
    </section>
  );
}

function ProfileInfoItem({label,value}){
  return (
    <div className="profile-info-item">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export default function PlayerProfile({
  player,
  club,
  isEditor,
  editingProfile,
  profileForm,
  desktopProfile,
  lockName,
  onProfileFormChange,
  onOpenEditor,
  onCloseEditor,
  onSaveProfile,
  profileSaving,
  profileSaveError,
  playerReview,
  playerReviewLoading,
  onLoadPlayerReview,
  onDeletePlayer,
  onMatch,
  refreshKey,
  onBack,
  backLabel = "Players",
  onClearReview,
  onRequestEdit,
  profileFocusRequest,
  mobile,
  polished,
  visible = true,
}){
  const profileSection = useRef(null);
  const profileHeading = useRef(null);
  const backgroundVideo = useRef(null);
  useEffect(() => {
    const video = backgroundVideo.current;
    if (!video || !desktopProfile) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let inView = false;
    function syncPlayback() {
      if (inView && !document.hidden && !motion.matches) {
        // Autoplay can be blocked. The player's poster stays visible in that case.
        video.play().catch(() => {});
      } else video.pause();
    }
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      syncPlayback();
    });
    observer.observe(video);
    motion.addEventListener("change", syncPlayback);
    document.addEventListener("visibilitychange", syncPlayback);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", syncPlayback);
      document.removeEventListener("visibilitychange", syncPlayback);
      video.pause();
    };
  }, [desktopProfile, visible, player.backgroundVideoUrl]);
  const stats = useResource("/stats/player/" + player._id, refreshKey);
  const season = stats.data?.seasons?.[0];
  const recent = stats.data?.stats?.recent || [];
  const profileLink = matchdayUrl({ tab: "players", player: player._id }, { share: true });
  useLayoutEffect(() => {
    if (!profileFocusRequest && (!mobile || !visible)) return;
    let waiting;
    const focusHeading = () => {
      waiting?.disconnect();
      const heading = profileHeading.current;
      if (!heading || document.activeElement?.closest('[role="dialog"]')) return;
      // A profile deep link can mount before the launch or handoff completes.
      const blocked = heading.closest("[inert]");
      if (blocked) {
        waiting = new MutationObserver(focusHeading);
        waiting.observe(blocked, { attributes: true, attributeFilter: ["inert"] });
        return;
      }
      if (waiting && document.activeElement !== document.body && document.activeElement !== heading) return;
      heading.focus({ preventScroll: true });
      if (profileFocusRequest) profileSection.current?.scrollIntoView({ block: "start", behavior: "instant" });
    };
    const frame = requestAnimationFrame(focusHeading);
    return () => { cancelAnimationFrame(frame); waiting?.disconnect(); };
  }, [mobile, profileFocusRequest, visible]);
  const dossier = mobile && polished && !desktopProfile;
  const profileViews = ["Overview", "Stats & history", "About"];
  const [profileView, setProfileView] = useState(() => {
    const previous = window.history.state?.ggProfileView;
    return dossier && previous?.player === String(player._id) && profileViews.includes(previous.view) ? previous.view : "Overview";
  });
  function selectProfileView(view) {
    setProfileView(view);
    if (dossier) {
      // Browser Back from a match should return to the tab it was opened from.
      window.history.replaceState({ ...window.history.state, ggProfileView: { player: String(player._id), view } }, "");
    }
  }
  const [attributesRevision,setAttributesRevision]=useState(0);
  const attributesPath = "/players/" + player._id + "/attributes";
  const {data: attributes, loading: attributesLoading, error: attributesError} =
    useResource(attributesPath, refreshKey + attributesRevision);
  const attributesReady = Boolean(attributes?.evidence);
  const profileBrand = useWorkspaceBrand();
  function loadAttributes() {
    invalidateResources([attributesPath]);
    setAttributesRevision(current => current + 1);
  }
  const shareCard=async()=>{
    const text=`${player.name} · ${attributes?.ovr ?? "Unrated"} OVR · ${profileBrand.name} Player Card`;
    if(navigator.share) await navigator.share({title:profileBrand.monogram + " Player Card",text});
    else if(navigator.clipboard) await navigator.clipboard.writeText(text);
  };
  const editProfile = isEditor ? onOpenEditor : onRequestEdit;
  const profileEditButton = editProfile && (
    <button type="button" className="secondary-button" aria-haspopup="dialog" onClick={editProfile}>
      {isEditor ? "Edit Profile" : "Request profile edit"}
    </button>
  );
  const profileLinkMenu = <details><summary>Profile link</summary>
    <label className="sr-only" htmlFor="mc-profile-link">Public player profile link</label>
    <input id="mc-profile-link" value={profileLink.href} readOnly onFocus={event => event.currentTarget.select()} />
  </details>;
  const portrait = player.profileImage
    ? <img src={player.profileImage} alt={player.name} className="profile-large-photo" />
    : <span className="profile-photo-fallback" aria-hidden="true">{player.name?.charAt(0).toUpperCase()}</span>;

  const ratingsPanel = <>
    <section className="card">
      <div className="section-heading"><div><p className="eyebrow">ATTRIBUTES & OVR</p><h3>{mobile ? `How good is ${player.name}?` : "Match-derived player profile"}</h3></div><button type="button" className="secondary-button" onClick={loadAttributes} disabled={attributesLoading}>{attributesLoading ? "Calculating..." : "Refresh"}</button></div>
      {attributesError ? <p className="muted">{attributesError}</p> : attributesLoading ? <p className="muted">Calculating from Match Record history...</p> : !attributesReady ? (
        <p className="muted">Player attributes are unavailable.</p>
      ) : <>
        <div className="profile-attributes-summary"><div><span>OVR</span><strong>{attributes.ovr ?? "—"}</strong></div><div><span>MATCHES</span><strong>{attributes.matchesPlayed}</strong></div><div><span>STATUS</span><strong>{attributes.sampleStage}</strong></div></div>
        {mobile && <AttributeRadar values={attributes.attributes} overall={attributes.ovr} />}
        <div className="profile-attributes-grid">{Object.entries(attributes.attributes || {}).map(([key,value]) => <div key={key}><span>{key.toUpperCase()}</span><strong>{value ?? "—"}</strong></div>)}</div>
        <p className="muted">Evidence: {attributes.evidence.matchesAnalyzed} Match Record matches analyzed. OVR is derived and is not stored as a manual player field.</p>
      </>}
    </section>
    {attributesReady && !attributesError && <PlayerCard player={player} attributes={attributes} onShare={shareCard} />}
  </>;

  return (
    <section className={mobile ? "player-profile ballers-player-profile" : "player-profile"}
      data-desktop-profile={desktopProfile || undefined} data-mobile-profile-polished={polished || undefined} data-mobile-profile-dossier={dossier || undefined} ref={profileSection} data-signature-page-enter>
    
      <button
        type="button"
        className="back-button"
        onClick={() => {
          onBack();
    
          onClearReview();
        }}
      >
        ← Back to {backLabel}
      </button>
    
      {desktopProfile ? <div className="bl-player-studio">
        <div className="bl-player-set">
          {visible && player.backgroundVideoUrl && <video className="bl-studio-video" src={player.backgroundVideoUrl} poster={player.profileImage || undefined}
            ref={backgroundVideo} muted loop playsInline preload="metadata" aria-hidden="true" />}
          <div className="bl-studio-portrait" data-default-portrait={!player.profileImage || undefined}>{portrait}</div>
          {player.jerseyNumber != null && <span className="bl-studio-number" aria-label={`Shirt number ${player.jerseyNumber}`}>{player.jerseyNumber}</span>}
        </div>
        <div className="bl-studio-dossier">
          <p className="eyebrow">Career / Player profile</p>
          <h2 ref={profileHeading} tabIndex={-1}>{player.name}</h2>
          <p className="bl-studio-role"><span>{player.position || player.preferredPositions?.join(" / ") || "Position not set"}</span>{club?.name}</p>
          <PlayerSeasonSnapshot titleId="bl-career-season" seasons={stats.data?.seasons} ratingName={profileBrand.rating}
            loading={stats.loading} error={stats.error} />
          {!!recent.length && <section className="bl-studio-form">
            <h3>Recent form (last 5)</h3>
            {recent.slice(0, 5).map(match => <button key={match.matchId} type="button" data-result={match.result}
              aria-label={`Open ${formatDate(match.date)} result (${match.result})`} onClick={() => onMatch(match.matchId)}>{match.result}</button>)}
          </section>}
          <PlayerStyles profile={stats.data?.styles} />
          <div className="bl-studio-tools">{profileEditButton}{profileLinkMenu}</div>
          <nav aria-label="Profile chapters">
            {[["Overview", ".profile-info-grid"], ...(stats.data?.stats ? [["Stats & history", ".gg-profile-rating"]] : []), ["Player card", ".bl-career-attributes"], ["About", ".profile-bio"]].map(([label, selector]) =>
              <button type="button" key={label} onClick={() => {
                const target = profileSection.current.querySelector(selector);
                if (target) {
                  target.tabIndex = -1;
                  target.focus({ preventScroll: true });
                  target.scrollIntoView({ block: "start" });
                }
              }}>{label}</button>)}
          </nav>
        </div>
        <div className="bl-studio-analysis">
          <h3>Performance {stats.data?.stats?.ggRating != null && <span>{profileBrand.rating} <b>{Number(stats.data.stats.ggRating).toFixed(2)}</b></span>}</h3>
          {attributesReady && !attributesError ? <div className="bl-studio-attributes">
            <AttributeRadar values={attributes.attributes} overall={attributes.ovr} />
            <dl>{Object.entries(attributes.attributes || {}).map(([key, value]) =>
              <div key={key}><dt>{key}</dt><dd>{value ?? "—"}</dd></div>)}</dl>
          </div> : <p role="status">{attributesLoading ? "Calculating attributes…" : attributesError || "Player attributes unavailable."}</p>}
          {stats.data && <RecentPlayerMatches matches={stats.data.matches} onMatch={onMatch} />}
        </div>
      </div> : dossier ? <div className="bl-profile-lead bl-dossier-lead">
        <div className="bl-profile-identity bl-dossier-identity">
          <BallersAvatar player={player} />
          <div className="bl-dossier-person">
            <p className="eyebrow">Player{club?.name ? " / " + club.name : ""}</p>
            <h2 ref={profileHeading} tabIndex={-1}>{player.name}</h2>
            <p>{[player.position || player.preferredPositions?.join(" / ") || "Position not set", club?.name].filter(Boolean).join(" · ")}</p>
          </div>
          <div className="bl-dossier-ovr" aria-label={"Overall rating " + (attributesReady && !attributesError ? attributes.ovr ?? "unrated" : "unavailable")}>
            <strong>{attributesReady && !attributesError ? attributes.ovr ?? "—" : "—"}</strong><small>OVR</small>
          </div>
        </div>
      </div> : polished ? <div className="bl-profile-lead bl-mobile-feature">
        <div className="bl-profile-identity">
          <BallersAvatar player={player} />
          <div>
            <h2 ref={profileHeading} tabIndex={-1}>{player.name}</h2>
            <p>{player.position || player.preferredPositions?.join(" / ") || "Position not set"}</p>
            {club && <p>{club.name}</p>}
          </div>
        </div>
        <PlayerSeasonSnapshot titleId="bl-profile-season-title" seasons={stats.data?.seasons} ratingName={profileBrand.rating}
          loading={stats.loading} error={stats.error} />
      </div> : <section className={`profile-hero card profile-hero-media${!mobile && player.backgroundVideoUrl ? " has-profile-video" : ""}`}>
        <div className="profile-hero-backdrop" aria-hidden="true">
          {!mobile && visible && player.backgroundVideoUrl ? (
            <video
              className="profile-hero-video"
              src={player.backgroundVideoUrl}
              poster={player.profileImage || undefined}
              ref={backgroundVideo}
              autoPlay={!desktopProfile}
              muted
              loop
              playsInline
              preload="metadata"
            />
          ) : player.profileImage ? (
            <img className="profile-hero-image" src={player.profileImage} alt="" />
          ) : null}
          <div className="profile-hero-shade" />
        </div>

        <div className="profile-photo-wrap profile-hero-foreground">
          {portrait}
        </div>
        {mobile && player.jerseyNumber != null && <span className="ballers-jersey" aria-label={`Shirt number ${player.jerseyNumber}`}>{player.jerseyNumber}</span>}

        <div className="profile-heading profile-hero-foreground">
    
          <p className="eyebrow">
            PLAYER PROFILE
          </p>
    
          <h2 ref={profileHeading} tabIndex={-1}>
            {
              player.name
            }
          </h2>
    
          <p>
            {
              player.position ||
              "Position not set"
            }
          </p>
          <PlayerStyles profile={stats.data?.styles} />
        </div>
        {profileEditButton}
    
      </section>}

      {polished && <>
        <MobileSegments className="bl-profile-categories" label="Player profile views"
          value={profileView} onChange={selectProfileView} options={profileViews.map(view => [view, view])} />
        {!dossier && <>
          {stats.data && <RecentPlayerMatches matches={stats.data.matches} onMatch={onMatch} />}
          <div className="bl-profile-actions">
            <PlayerStyles profile={stats.data?.styles} />
            {profileEditButton}
            {profileLinkMenu}
          </div>
        </>}
      </>}
    
      {mobile && !polished && <section className="mc-panel mc-player-season" aria-label="Season numbers and recent form">
        {season && <><h3>{season.year} season</h3><dl>
          <div><dt>Matches</dt><dd>{season.matches}</dd></div><div><dt>Goals</dt><dd>{season.goals}</dd></div>
          <div><dt>Assists</dt><dd>{season.assists}</dd></div>
        </dl></>}
        {recent.length > 0 && <div><h3>Recent appearances</h3><div className="mc-form-results">
          {recent.map(match => <button type="button" className="secondary-button" key={match.matchId}
            aria-label={`Open ${formatDate(match.date)} result (${match.result})`} onClick={() => onMatch(match.matchId)}>{match.result}</button>)}
        </div></div>}
        {profileLinkMenu}
      </section>}
      {mobile && !polished && <div className="ballers-segments ballers-profile-switch"
        role="group" aria-label="Player profile views">
        {["Overview", "Stats & history", "About"].map(view => <button key={view} type="button" aria-pressed={profileView === view}
          onClick={() => setProfileView(view)}>{view}</button>)}
      </div>}
      {mobile && profileView === "Overview" && (dossier ? <div className="bl-dossier-content">
        <PlayerSeasonSnapshot titleId="bl-profile-season-title" seasons={stats.data?.seasons} ratingName={profileBrand.rating}
          loading={stats.loading} error={stats.error} dossier />
        {stats.data?.styles && <section className="bl-dossier-panel bl-dossier-styles"><h3>Playing style</h3><PlayerStyles profile={stats.data.styles} /></section>}
        <DossierAttributes attributes={attributes} loading={attributesLoading} error={attributesError} onRefresh={loadAttributes}/>
        {attributesReady && !attributesError && <PlayerCard player={player} attributes={attributes} onShare={shareCard} />}
      </div> : ratingsPanel)}
      {mobile && profileView === "Stats & history" && (dossier ?
        <div className="bl-dossier-content"><ProfileInsights playerId={player._id} onMatch={onMatch} resource={stats} mobile dossier refreshKey={refreshKey}/></div> :
        <ProfileInsights playerId={player._id} onMatch={onMatch} resource={stats} mobile />)}

      {visible && editingProfile && isEditor && (
        <Modal title="Edit player profile" onClose={onCloseEditor} className="gg-player-edit-modal">
    
          <form
            onSubmit={
              onSaveProfile
            }
          >
    
            <div className="form-grid">
    
              <label>
                <span>
                  Name
                </span>
    
                <input
                  readOnly={lockName}
                  value={
                    profileForm.name
                  }
                  onChange={(
                    event
                  ) =>
                    onProfileFormChange(
                      (
                        current
                      ) => ({
                        ...current,
                        name:
                          event.target.value,
                      })
                    )
                  }
                />
                {lockName && <small>Change your display name in Ballers account settings.</small>}
              </label>
    
              <label>
                <span>
                  Profile Image URL
                </span>
    
                <input
                  value={
                    profileForm.profileImage
                  }
                  onChange={(
                    event
                  ) =>
                    onProfileFormChange(
                      (
                        current
                      ) => ({
                        ...current,
                        profileImage:
                          event.target.value,
                      })
                    )
                  }
                />
              </label>
    
            </div>
    
            <div className="profile-fields-grid">
    
              {[
                [
                  "height",
                  "Height (cm)",
                ],
                [
                  "weight",
                  "Weight (kg)",
                ],
                [
                  "position",
                  "Position",
                ],
                [
                  "jerseyNumber",
                  "Jersey Number",
                ],
              ].map(
                ([
                  field,
                  label,
                ]) => (
                  <label
                    key={
                      field
                    }
                  >
                    <span>
                      {
                        label
                      }
                    </span>
    
                    <input
                      type={
                        field ===
                        "height" ||
                        field ===
                        "weight" ||
                        field ===
                        "jerseyNumber"
                          ? "number"
                          : "text"
                      }
                      value={
                        profileForm[
                          field
                        ]
                      }
                      onChange={(
                        event
                      ) =>
                        onProfileFormChange(
                          (
                            current
                          ) => ({
                            ...current,
                            [field]:
                              event
                                .target
                                .value,
                          })
                        )
                      }
                    />
                  </label>
                )
              )}
    
              <label>
                <span>
                  Preferred Foot
                </span>
    
                <select
                  value={
                    profileForm.preferredFoot
                  }
                  onChange={(
                    event
                  ) =>
                    onProfileFormChange(
                      (
                        current
                      ) => ({
                        ...current,
                        preferredFoot:
                          event.target.value,
                      })
                    )
                  }
                >
                  <option value="">
                    Not set
                  </option>
    
                  <option value="Left">
                    Left
                  </option>
    
                  <option value="Right">
                    Right
                  </option>
    
                  <option value="Both">
                    Both
                  </option>
                </select>
              </label>
    
              <label>
                <span>
                  Date of Birth
                </span>
    
                <input
                  type="date"
                  value={
                    profileForm.dateOfBirth
                  }
                  onChange={(
                    event
                  ) =>
                    onProfileFormChange(
                      (
                        current
                      ) => ({
                        ...current,
                        dateOfBirth:
                          event.target.value,
                      })
                    )
                  }
                />
              </label>
    
            </div>
    
            <label>
              <span>
                Bio
              </span>
    
              <textarea
                rows="5"
                value={
                  profileForm.bio
                }
                onChange={(
                  event
                ) =>
                  onProfileFormChange(
                    (
                      current
                    ) => ({
                      ...current,
                      bio:
                        event.target.value,
                    })
                  )
                }
              />
            </label>
    
            {profileSaveError && <p className="global-message" role="alert">{profileSaveError}</p>}
            <button
              type="submit"
              className="save-button"
              disabled={
                profileSaving
              }
            >
              {
                profileSaving
                  ? "Saving..."
                  : "Save Profile"
              }
            </button>
    
            <AdminPreferredPositions key={player._id} player={player} />
          </form>
    
        </Modal>
      )}
        {dossier ? profileView === "About" && <div className="bl-dossier-content bl-dossier-about">
          <section className="bl-dossier-panel">
            <div className="bl-dossier-heading"><div><p className="eyebrow">Player information</p><h3>The player</h3></div></div>
            <div className="bl-dossier-facts">
              <ProfileInfoItem label="Position" value={player.position || "—"}/>
              <ProfileInfoItem label="Current club" value={club?.name || "—"}/>
              <ProfileInfoItem label="Height" value={player.height ? player.height + " cm" : "—"}/>
              <ProfileInfoItem label="Weight" value={player.weight ? player.weight + " kg" : "—"}/>
              <ProfileInfoItem label="Preferred Foot" value={player.preferredFoot || "—"}/>
              <ProfileInfoItem label="Jersey" value={player.jerseyNumber ?? "—"}/>
              <ProfileInfoItem label="Date of Birth" value={formatDate(player.dateOfBirth)}/>
            </div>
          </section>
          <section className="bl-dossier-panel profile-bio">
            <div className="bl-dossier-heading"><div><p className="eyebrow">Profile</p><h3>Biography</h3></div></div>
            <p>{player.bio || "No player bio added yet."}</p>
          </section>
          <section className="bl-dossier-panel bl-dossier-editorial">
            <div className="bl-dossier-editorial-art" aria-hidden="true"/>
            <div className="bl-dossier-editorial-copy"><p className="eyebrow">AI editorial</p><h3>Player Review</h3>
              {playerReview ? <div className="ai-review"><p>{playerReview.review}</p></div> : <p>Generate a review from the player's statistics.</p>}
              <button type="button" className="secondary-button" disabled={playerReviewLoading} onClick={() => onLoadPlayerReview(player._id)}>
                {playerReviewLoading ? "Writing..." : "Generate Review"}
              </button>
            </div>
          </section>
          <div className="bl-dossier-actions bl-profile-actions">{profileEditButton}{profileLinkMenu}</div>
          {isEditor && <button type="button" className="danger-button" onClick={() => onDeletePlayer(player._id)}>Delete Player</button>}
        </div> : <div hidden={mobile && profileView !== "About"}>
          <div className="profile-info-grid">
    
            <ProfileInfoItem
              label="Height"
              value={
                player.height
                  ? `${player.height} cm`
                  : "—"
              }
            />
    
            <ProfileInfoItem
              label="Weight"
              value={
                player.weight
                  ? `${player.weight} kg`
                  : "—"
              }
            />
    
            <ProfileInfoItem
              label="Position"
              value={
                player.position ||
                "—"
              }
            />
    
            <ProfileInfoItem
              label="Preferred Foot"
              value={
                player.preferredFoot ||
                "—"
              }
            />
    
            <ProfileInfoItem
              label="Jersey"
              value={
                player.jerseyNumber ??
                "—"
              }
            />
    
            <ProfileInfoItem
              label="Date of Birth"
              value={
                formatDate(
                  player.dateOfBirth
                )
              }
            />
    
          </div>
    
          {!mobile && <ProfileInsights playerId={player._id} onMatch={onMatch} resource={stats} />}
          {desktopProfile ? <div className="bl-career-attributes">{ratingsPanel}</div> : !mobile && ratingsPanel}

          <section className="card">
    
            <div className="section-heading">
    
              <div>
                <p className="eyebrow">
                  AI EDITORIAL
                </p>
    
                <h3>
                  Player Review
                </h3>
              </div>
    
              <button
                type="button"
                className="secondary-button"
                disabled={
                  playerReviewLoading
                }
                onClick={() =>
                  onLoadPlayerReview(
                    player._id
                  )
                }
              >
                {
                  playerReviewLoading
                    ? "Writing..."
                    : "Generate Review"
                }
              </button>
    
            </div>
    
            {playerReview ? (
              <div className="ai-review">
                <p>
                  {
                    playerReview.review
                  }
                </p>
              </div>
            ) : (
              <p className="muted">
                Generate a review from the
                player's statistics.
              </p>
            )}
    
          </section>
    
          <section className="card profile-bio">

            <p className="eyebrow">
              ABOUT
            </p>

            <p>
              {
                player.bio ||
                "No player bio added yet."
              }
            </p>

          </section>

          {isEditor && (
            <button
              type="button"
              className="danger-button"
              onClick={() =>
                onDeletePlayer(
                  player._id
                )
              }
            >
              Delete Player
            </button>
          )}

        </div>}
    
    </section>
  );
}

