import type {PlayerData} from '@/lib/types';
export interface ArcheryAim {x:number;y:number;power:number;drawing:boolean}
export interface ArcheryShot {shotId:string;revision:number;turn:number;x:number;y:number;power:number;heldMs:number}
export interface ArcheryImpact {x:number;y:number;score:number;time:number}
export interface Archer {player:PlayerData;participating:boolean;practiced:boolean;ready:boolean;withdrawn:boolean;rounds:number[][]}
export interface ArcherySession {
 revision:number;turn:number;stage:'setup'|'match'|'podium';phase:'aiming'|'flying'|'result';
 archers:Archer[];playerId:string|null;round:number;winds:number[];tvReady:boolean;error:string;awarded:boolean;
 shot?:ArcheryShot;result?:ArcheryImpact;
}
export interface ArcherySnapshot {revision:number;turn:number;elapsed:number;arrow:[number,number,number]|null;aim:ArcheryAim}
