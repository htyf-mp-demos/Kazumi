const fs=require('fs');const root='/Users/dgz/code/github/Kazumi/htyf';const out='/private/tmp/tooltip191-native-review';const ts=require(root+'/node_modules/typescript');
const code=ts.transpileModule(fs.readFileSync(root+'/src/utils/source-tooltip.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;const exportsPort={};new Function('exports',code)(exportsPort);
const expected=JSON.parse(fs.readFileSync(root+'/test-support/source-tooltip191/source-results.json'));const cases=JSON.parse(fs.readFileSync(root+'/test-support/source-tooltip191/cases.json'));
const localRoot=[[0,0],[402,0],[402,800],[0,800]],localAnchor=[[24,24],[48,24],[24,48]];
for(const platform of ['ios','android']){
const data=JSON.parse(fs.readFileSync(out+'/results-'+platform+'.json'));
const rows=data.map((r,i)=>{
 const source=expected[i];const c=cases[i];const p=(point,local)=>({x:local[0],y:local[1],pageX:point[0],pageY:point[1]});
 const frame=exportsPort.sourceTooltipPaintFrame(r.root.map((v,j)=>p(v,localRoot[j])),r.anchor.map((v,j)=>p(v,localAnchor[j])),null);
 const actual=frame&&exportsPort.sourceTooltipPosition({size:[frame.width,frame.height],child:[56,32],target:frame.target});
 const rb=r.overlayBounds,ab=r.anchorBounds;
 const oldTarget=[ab[0]+ab[2]/2-rb[0],ab[1]+ab[3]/2-rb[1]];
 const old=exportsPort.sourceTooltipPosition({size:[rb[2],rb[3]],child:[56,32],target:oldTarget});
 const error=actual&&source.position?Math.max(...actual.map((v,j)=>Math.abs(v-source.position[j]))):actual===source.position?0:null;
 const oldError=source.position?Math.max(...old.map((v,j)=>Math.abs(v-source.position[j]))):null;
 const projective=m=>m[3]!==0||m[7]!==0||m[11]!==0||m[15]!==1;
 const category=c.unresolved?'noncoplanar-open':source.visible?(projective(c.child)||projective(c.overlay)?'projective':'affine'):'singular';
 return {id:r.id,category,floatBytes:r.floatBytes,sourceVisible:source.visible,metricFrame:frame,metricPosition:actual,sourceTarget:source.target,sourcePosition:source.position,error,oldPosition:old,oldError,passes:error!==null&&error<1e-6};
});
const categories={};for(const category of ['affine','singular','projective','noncoplanar-open']){const r=rows.filter(x=>x.category===category);categories[category]={total:r.length,passesAt1e6:r.filter(x=>x.passes).length,maxError:Math.max(...r.map(x=>x.error??Infinity)),matchesAt1e4:r.filter(x=>x.error!==null&&x.error<1e-4).length,matchesAt1e3:r.filter(x=>x.error!==null&&x.error<1e-3).length,oldMismatches:r.filter(x=>x.oldError>1e-6).length};}
fs.writeFileSync(out+'/comparison-'+platform+'.json',JSON.stringify({scope:'Pinned C++ math and explicit tree ports; no native/device/runtime acceptance; noncoplanar row is never counted as acceptance',platform,categories,rows},null,2)+'\n');console.log(platform,JSON.stringify(categories));console.log(JSON.stringify(rows.find(r=>r.id==='identity--perspective'),null,2));
}
