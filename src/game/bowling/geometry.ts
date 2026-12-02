// Authored pin profile (radius, height), scaled for readable toy-sized bowling.
export const PIN_PROFILE:[number,number][] = [
 [.105,0],[.14,.025],[.18,.14],[.183,.27],[.155,.42],[.105,.58],
 [.073,.72],[.075,.84],[.11,.91],[.12,1.01],[.095,1.095],[.04,1.14],[0,1.15]
];
export const PIN_POSITIONS=Array.from({length:4},(_,row)=>
 Array.from({length:row+1},(_,col)=>({x:(col-row/2)*.9144,z:53+row*.792}))).flat();
export const LANE_HALF=1.6, BALL_RADIUS=.324;
export function pinHull():Float32Array {
 const vertices:number[]=[];
 for(const [r,y] of PIN_PROFILE)for(let i=0;i<12;i++){const a=i*Math.PI/6;vertices.push(Math.cos(a)*r,y-.575,Math.sin(a)*r);}
 return new Float32Array(vertices);
}
