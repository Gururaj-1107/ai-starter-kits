export function fit(brief:string,item:{name:string; stack:string; keywords:string|string[]; runtime?:string}):{
 allowed:boolean; hits:string[]; gaps:string[]; noDocker:boolean; requireDocker:boolean; constrained:boolean; score:number
};
