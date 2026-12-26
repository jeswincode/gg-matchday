import { workspaceModel } from "../config/workspaceModels.js";
import mongoose from "mongoose";
const participantSchema=new mongoose.Schema({player:{type:mongoose.Schema.Types.ObjectId,ref:"Player",required:true},rating:{type:Number,min:0,max:10,default:null},defensivePerformance:{type:Number,min:0,max:10,default:null},ratingSystem:{type:String,enum:["legacy","gg-v3"],default:"legacy"},performanceCodes:{type:[String],default:undefined},ownGoals:{type:Number,min:0,max:20,default:0},team:{type:String,enum:["A","B"],required:true}},{_id:false});
const matchEventSchema=new mongoose.Schema({player:{type:mongoose.Schema.Types.ObjectId,ref:"Player",required:true},type:{type:String,enum:["goal","assist"],required:true},minute:{type:Number,min:0,max:150,default:null}},{_id:false});
const matchSchema=new mongoose.Schema({correction:{type:mongoose.Schema.Types.Mixed,select:false},corrections:{type:[mongoose.Schema.Types.Mixed],select:false,default:undefined},classification:{type:mongoose.Schema.Types.Mixed},clubSyncPending:Boolean,clubVotePending:Boolean,clubFixtureId:{type:mongoose.Schema.Types.ObjectId},votingClosed:{type:Boolean,default:false},voteVersion:{type:Number,default:0},motmWinner:{type:mongoose.Schema.Types.ObjectId,ref:"Player",default:null},date:{type:Date,required:true,default:Date.now},name:{type:String,trim:true,default:"Football Match",maxlength:160},teamA:{label:{type:String,trim:true,default:"Team A",maxlength:80},score:{type:Number,required:true,min:0}},teamB:{label:{type:String,trim:true,default:"Team B",maxlength:80},score:{type:Number,required:true,min:0}},participants:{type:[participantSchema],default:[]},events:{type:[matchEventSchema],default:[]}},{timestamps:true});
// Old clients and historical rows have no key. Identical matches may be
// legitimate, so only an explicit repeat of one recording is deduplicated.
matchSchema.add({
  submissionKey: { type: String, select: false, immutable: true },
  submissionDigest: { type: String, select: false, immutable: true },
});
matchSchema.index({ submissionKey: 1 }, { unique: true, sparse: true });
matchSchema.index({clubFixtureId:1},{unique:true,sparse:true});
matchSchema.index({date:-1});matchSchema.index({"participants.player":1,date:-1});
matchSchema.pre("validate",function recalculateScores(){const participants=this.participants||[],events=this.events||[];const hasGoalEvents=events.some(event=>event?.type==="goal");const hasOwnGoals=participants.some(participant=>Number(participant.ownGoals||0)>0);if(!this.isNew&&!hasGoalEvents&&!hasOwnGoals)return;const playerId=value=>String(value?._id??value);const side=new Map(participants.map(participant=>[playerId(participant.player),participant.team]));const normalGoals=team=>events.filter(event=>event.type==="goal"&&side.get(playerId(event.player))===team).length;const ownGoalsAgainst=team=>participants.filter(participant=>participant.team!==team).reduce((sum,participant)=>sum+Number(participant.ownGoals||0),0);if(this.teamA)this.teamA.score=normalGoals("A")+ownGoalsAgainst("A");if(this.teamB)this.teamB.score=normalGoals("B")+ownGoalsAgainst("B");});
export default workspaceModel(mongoose.model("Match",matchSchema));
