// Explicit approved-member API fixture for tests that exercise restricted references.
const {isAdult} = require('../../src/content-access');
async function approvedAdultAccount(target,catalogs) {
  const user={id:'approved-adult-fixture',username:'approved-fixture',createdAt:'2026-12-01',adultAccess:{status:'approved'}};
  let state={favorites:[],references:[],preferences:{theme:'light',uiLocale:'zh',lang:'zh',tl:'zh',copyRefs:true,adult:false,ageConfirmedAt:null}},revision=0;
  await target.route('**/api/app/**',route=>{
    const request=route.request(),path=new URL(request.url()).pathname,input=request.method()==='GET'?null:request.postDataJSON();
    const reply=data=>route.fulfill({json:{code:0,data}});
    if(path==='/api/app/me')return reply({user});
    if(path==='/api/app/me/state'){if(input){state=input.state;revision++}return reply({state,revision})}
    if(path==='/api/app/me/adult-preference'){state.preferences.adult=input.enabled;state.preferences.ageConfirmedAt=Date.now();revision++;return reply({user,state,revision})}
    if(path==='/api/app/me/adult-access')return reply({user,enabled:state.preferences.adult});
    if(path==='/api/app/me/api-config')return reply({revision:0,config:{prov:'openai',field:'image[]',proto:'edits',hasKey:false}});
    if(path==='/api/app/me/api-key')return reply({key:''});
    if(path==='/api/app/me/free-generation')return reply({enabled:false,model:'',dailyLimit:0,used:0,reserved:0,remaining:0,resetsAt:'2026-12-03T00:00:00+08:00'});
    if(path.startsWith('/api/app/catalog/')){
      if(!state.preferences.adult)return route.fulfill({status:403,json:{code:403,msg:'18+ is disabled'}});
      const value=catalogs[path.slice('/api/app/catalog/'.length)+'.json']||[];
      const items=(Array.isArray(value)?value:value.items).filter(isAdult).map(item=>({...item,a:1}));
      return route.fulfill({json:Array.isArray(value)?items:{...value,items}});
    }
    return route.fulfill({status:404,json:{code:404,msg:path}});
  });
}
module.exports={approvedAdultAccount};
