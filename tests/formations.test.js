import test from 'node:test';import assert from 'node:assert/strict';import {formations,lineupPositions,selectSquad} from '../src/lib/formations.js';
test('every named formation has its distinct eleven-slot layout',()=>{for(const [name,slots] of Object.entries(formations)){assert.equal(slots.length,11,name);assert.equal(slots.filter(s=>s.position==='GK').length,1);for(const s of slots)assert.ok(s.x>0&&s.x<100&&s.y>0&&s.y<100);}assert.notDeepEqual(formations['4-3-3'],formations['4-2-4']);assert.equal(formations['4-2-4'].filter(s=>['ST','LW','RW'].includes(s.position)).length,4);});
test('assignment maximizes positional fit without inventing positions or repeating players',()=>{const players=formations['4-3-3'].map((s,i)=>({_id:String(i),name:`P${i}`,preferredPositions:[s.position]}));const result=selectSquad(players,[],'4-3-3');assert.equal(result.starting.length,11);assert.equal(new Set(result.starting.map(a=>a.player._id)).size,11);assert.equal(result.bench.length,0);for(const a of result.starting)assert.ok(a.player.preferredPositions.includes(a.position));});
test('insufficient approved data leaves vacancies and bench intact',()=>{const p={_id:'x',name:'Unlinked',position:'ST',preferredPositions:[]};const result=selectSquad([p],[],'4-3-3');assert.equal(result.starting.length,0);assert.equal(result.bench.length,1);});
test('flexible players do not greedily displace scarce specialists',()=>{const players=[{_id:'1',name:'Flexible',preferredPositions:['GK','ST']},{_id:'2',name:'Keeper',preferredPositions:['GK']}];const result=selectSquad(players,[{playerId:'1',ggRating:9},{playerId:'2',ggRating:8}],'4-3-3');assert.equal(result.starting.length,2);assert.equal(result.starting.find(a=>a.player._id==='2').position,'GK');});

test('mobile lineup uses full position names and roster positions without guessing', () => {
  assert.deepEqual(lineupPositions({ preferredPositions: ['Centre Back', 'central defensive midfielder', 'cb'], position: 'striker' }), ['CB', 'CDM']);
  assert.deepEqual(lineupPositions({ preferredPositions: [], position: 'goalkeeper' }), ['GK']);
  assert.deepEqual(lineupPositions({ position: 'midfielder' }), []);
});
