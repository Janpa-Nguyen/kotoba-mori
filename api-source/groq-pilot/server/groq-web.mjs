import {Buffer} from 'node:buffer';
export async function serve(request,call){
 let out={status:503,body:{code:'pilot-unavailable'}};
 try{
  if(call)out=await call({method:request.method,headers:Object.fromEntries(request.headers),signal:request.signal,readBody:async limit=>{
   const declared=request.headers.get('content-length');if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>limit))throw Error('body-limit');
   if(!request.body){if(limit===0&&(declared===null||declared==='0'))return Buffer.alloc(0);throw Error('missing-body')}
   const reader=request.body.getReader();let length=0;const parts=[];
   try{while(true){const {value,done}=await reader.read();if(done)break;length+=value.byteLength;if(length>limit)throw Error('body-limit');parts.push(Buffer.from(value));}}
   finally{await reader.cancel().catch(()=>{})}
   if(declared!==null&&Number(declared)!==length)throw Error('wrong-size');return Buffer.concat(parts);
  }});
 }catch{}
 const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 if(Number.isSafeInteger(out.body.retryAfter))headers['Retry-After']=String(out.body.retryAfter);
 return new Response(JSON.stringify(out.body),{status:out.status,headers});
}

