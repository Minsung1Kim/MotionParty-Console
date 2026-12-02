import type { BowlingFrame } from './types';

export function frameComplete(rolls: number[], last: boolean): boolean {
  if (!last) return rolls[0] === 10 || rolls.length >= 2;
  if (rolls.length < 2) return false;
  return rolls[0] < 10 && rolls[0] + rolls[1] < 10 || rolls.length >= 3;
}
export function freshRackAfter(rolls:number[],last:boolean):boolean {
  if (frameComplete(rolls,last)) return true;
  if (!last) return false;
  return rolls.length===1 && rolls[0]===10 ||
    rolls.length===2 && (rolls[0]+rolls[1]===10 || rolls[1]===10);
}
export function scorecard(frames:BowlingFrame[], count:number) {
  let cumulative=0, unresolved=false;
  return Array.from({length:count},(_,i)=>{
    const rolls=frames[i]?.rolls??[];
    const next=frames.slice(i+1).flatMap(f=>f.rolls);
    let score:number|null=null;
    if(i===count-1){if(frameComplete(rolls,true))score=rolls.reduce((a,b)=>a+b,0);}
    else if(rolls[0]===10){if(next.length>=2)score=10+next[0]+next[1];}
    else if(rolls.length===2){if(rolls[0]+rolls[1]===10){if(next.length)score=10+next[0];}else score=rolls[0]+rolls[1];}
    if(score===null)unresolved=true;else cumulative+=score;
    return {rolls,score,cumulative:unresolved?null:cumulative};
  });
}
export function totalScore(frames:BowlingFrame[],count:number){return scorecard(frames,count).reduce((sum,f)=>sum+(f.score??0),0);}
export function rollSymbols(rolls:number[],last:boolean):string[] {
  return rolls.map((n,i)=>{
    const fresh=i===0 || last && rolls[i-1]===10 && (i===1 || rolls[0]===10);
    if(n===10&&fresh)return 'X';
    if(i>0&&!fresh&&rolls[i-1]+n===10)return '/';
    return n===0?'–':String(n);
  });
}
