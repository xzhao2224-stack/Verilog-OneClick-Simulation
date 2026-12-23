const v=require('vscode'),fs=require('fs'),p=require('path'),os=require('os'),{spawn}=require('child_process'),rl=require('readline');
const f=fs.promises,hdl=/\.s?v$/i;
const stripped=s=>s.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,' ');
async function layout(file){
 const stream=fs.createReadStream(file), lines=rl.createInterface({input:stream,crlfDelay:Infinity});
 const path=[],rows=[];let complete=false;
 try{for await(const line of lines){
  const a=line.trim().split(/\s+/);
  if(a[0]==='$scope')path.push(a[2]);
  if(a[0]==='$upscope')path.pop();
  if(a[0]==='$enddefinitions'){complete=true;break}
  if(a[0]!=='$var'||a[1]==='parameter'||rows.length>=256)continue;
  const name=a[4], suffix=/^\[\d+(:\d+)?\]$/.test(a[5])?a[5]:'';
  if(![...path,name].every(x=>/^[\w$]+$/.test(x)))continue;
  const id=[...path,name+suffix].join('.');
  if(rows.some(r=>r.id===id||r.code===a[3]||(path.length===2&&path[1]==='dut'&&r.id===path[0]+'.'+name+suffix)))continue;
  const fmt=/^(timer|countdown|now_time|cnt|count)$/i.test(name)?'24':'28';
  rows.push({id,code:a[3],fmt,rank:['clk','cp','light','now_light','countdown','now_time','current_state','next_state','timer'].indexOf(name)});
 }}finally{stream.destroy()}
 if(!complete)throw Error('波形不是完整的 VCD 文件');
 return rows.sort((a,b)=>(a.rank<0?99:a.rank)-(b.rank<0?99:b.rank)).slice(0,64).map(r=>'@'+r.fmt+'\n'+r.id+'\n').join('');
}
function execute(cmd,args,cwd,out,token){
 return new Promise((resolve,reject)=>{
 const child=spawn(cmd,args,{cwd,windowsHide:true,stdio:['ignore','pipe','pipe']});
 let reason='';
 for(const s of [child.stdout,child.stderr]){s.setEncoding('utf8');s.on('data',d=>out.append(d))}
 const stop=token.onCancellationRequested(()=>{reason='已取消';child.kill()});
 const timeout=setTimeout(()=>{reason='运行超过 60 秒，请检查测试文件是否有 $finish';child.kill()},60000);
 child.once('error',e=>reject(Error(cmd+' 启动失败，请检查 PATH。'+e.message)));
 child.once('close',code=>{clearTimeout(timeout);stop.dispose();if(code===0&&!reason)resolve();else reject(Error(reason||cmd+' 执行失败，详见输出'))});
 });
}
async function select(dir,name,store,force){
 const key='target:'+p.join(dir,name);
 const old=store.get(key);
 if(!force&&old&&old.files.every(x=>fs.existsSync(p.join(dir,x))))return old;
 const files=(await f.readdir(dir,{withFileTypes:true})).filter(x=>x.isFile()&&hdl.test(x.name)).map(x=>x.name);
 const pair=['traffic.v','tb_traffic.v'];
 const preset=pair.includes(name)&&pair.every(x=>files.includes(x));
 let chosen=preset?pair:[name],top;
 if(force||!preset||old){
 const result=await v.window.showQuickPick(files.map(x=>({label:x,picked:(old?.files||chosen).includes(x)})),{canPickMany:true,title:'勾选本次仿真的文件（包含当前文件）',placeHolder:'只选设计文件、测试文件及所需模块，按回车确认'});
 if(!result)return;
 chosen=result.map(x=>x.label);
 if(!chosen.includes(name))throw Error('请包含当前文件，或从要运行的文件打开选择器');
 }
 const mods=[];
 for(const x of chosen){
 const doc=v.workspace.textDocuments.find(d=>d.uri.fsPath===p.join(dir,x));
 const src=stripped(doc?doc.getText():await f.readFile(p.join(dir,x),'utf8'));
 for(const m of src.matchAll(/\bmodule\s+(?:(?:automatic|static)\s+)?([a-zA-Z_][\w$]*)/g))mods.push({label:m[1],description:x});
 }
 if(!mods.length)throw Error('未找到模块，请检查文件内容');
 if(!force&&!old&&preset&&mods.some(x=>x.label==='tb_traffic'))top='tb_traffic';
 else top=mods.length===1?mods[0].label:(await v.window.showQuickPick(mods.sort((a,b)=>Number(/^tb/i.test(b.label))-Number(/^tb/i.test(a.label))),{title:'选择测试顶层模块，通常选 tb_ 开头的模块'}))?.label;
 if(!top)return;
 const target={files:chosen,top};
 for(const x of chosen){const k='target:'+p.join(dir,x);if(k===key||!store.get(k)||JSON.stringify(store.get(k))===JSON.stringify(old))await store.update(k,target)}
 return target;
}
async function simulate(dir,target,out,token){
 const sources=target.files.map(x=>p.join(dir,x));
 for(const d of v.workspace.textDocuments)if(sources.includes(d.uri.fsPath)&&d.isDirty&&!await d.save())throw Error('保存失败 '+d.fileName);
 const cwd=await f.mkdtemp(p.join(os.tmpdir(),'hdl-wave-'));
 out.clear();out.show(true);out.appendLine('顶层 '+target.top+'  |  '+target.files.join('、')+'\n输出目录 '+cwd);
 const args=['-g2012','-I',dir,'-s',target.top,'-o','sim.vvp',...sources];
 const text=stripped((await Promise.all(sources.map(x=>f.readFile(x,'utf8')))).join('\n'));
 if(!/\$dumpvars\b/.test(text)){
 await f.writeFile(p.join(cwd,'wave.v'),'module __hdl_wave_helper; initial begin $dumpfile("wave.vcd"); $dumpvars(0, '+target.top+'); end endmodule\n');
 args.push('-s','__hdl_wave_helper','wave.v');
 }
 await execute('iverilog',args,cwd,out,token);
 if(token.isCancellationRequested)return;
 await execute('vvp',['sim.vvp'],cwd,out,token);
 if(token.isCancellationRequested)return;
 const files=(await f.readdir(cwd)).filter(x=>/\.vcd$/i.test(x)||x==='dump.vcd');
 if(!files.length)throw Error('未生成波形，请让 $dumpfile 使用简单文件名，例如 traffic.vcd');
 const file=files.length===1?files[0]:await v.window.showQuickPick(files,{title:'选择波形文件'});
 if(!file)return;
 const save=await layout(p.join(cwd,file));
 if(!save)throw Error('没有可显示的信号，请检查 $dumpvars');
 await f.writeFile(p.join(cwd,'view.gtkw'),save);
 await new Promise((resolve,reject)=>{
 const g=spawn('gtkwave',['-f',p.join(cwd,file),'-a',p.join(cwd,'view.gtkw')],{cwd,detached:true,stdio:'ignore'});
 g.once('error',reject);g.once('spawn',()=>{g.unref();resolve()});
 });
 out.appendLine('已启动 GTKWave');
}
let panel;
function showGuide(top,guide){
 try{
 if(!panel){
 panel=v.window.createWebviewPanel('hdlButton.guide','仿真说明',{viewColumn:v.ViewColumn.Beside,preserveFocus:true},{enableScripts:false,localResourceRoots:[]});
 panel.onDidDispose(()=>{panel=undefined});
 }else panel.reveal(panel.viewColumn,true);
 panel.webview.html=require('./guide').render(top,guide);
 }catch(e){v.window.showWarningMessage('说明已保存在测试文件开头。')}
}
async function createBench(file,store){
 const api=require('./generate'),dir=p.dirname(file),name=p.basename(file),base=p.parse(name).name;
 const doc=await v.workspace.openTextDocument(v.Uri.file(file));
 if(doc.isDirty&&!await doc.save())throw Error('设计文件未保存');
 const mods=api.modules(doc.getText());
 if(!mods.length)throw Error('未找到设计模块，请先打开设计文件');
 const m=mods.length===1?mods[0]:await v.window.showQuickPick(mods,{title:'选择被测设计模块'});
 if(!m)return;
 const {code,top,guide}=api.generate(m);
 const tb='tb_'+base+'.v',dest=p.join(dir,tb);
 const open=v.workspace.textDocuments.some(d=>d.uri.fsPath.toLowerCase()===dest.toLowerCase());
 if(open||fs.existsSync(dest)){
 const previous=v.workspace.textDocuments.find(d=>d.uri.fsPath.toLowerCase()===dest.toLowerCase());
 const existing=previous?previous.getText():await f.readFile(dest,'utf8');
 const normalize=s=>s.replace(/\r/g,'').replace(/^\s*\/\/.*$/gm,'').replace(/\s+/g,' ').trim();
 if(normalize(existing)===normalize(code)){showGuide(top,guide);return}
 const choice=await v.window.showWarningMessage(tb+' 已存在，已保留原文件。如需运行已有测试，请使用圆形播放按钮。','打开原文件');
 if(choice)await v.window.showTextDocument(v.Uri.file(dest));
 return;
 }
 await f.writeFile(dest,code,{flag:'wx'});
 const t={files:[name,tb],top};
 for(const x of t.files)await store.update('target:'+p.join(dir,x),t);
 await v.window.showTextDocument(v.Uri.file(dest),{preview:false,preserveFocus:true});
 showGuide(top,guide);
 return t;
}
exports.activate=ctx=>{
 const out=v.window.createOutputChannel('Verilog 一键仿真');ctx.subscriptions.push(out);
 let busy=false;
 for(const op of ['run','pick','generate'])ctx.subscriptions.push(v.commands.registerCommand('hdlButton.'+op,async uri=>{
 if(busy)return v.window.showInformationMessage('已有仿真任务正在运行');
 const file=uri?.fsPath||v.window.activeTextEditor?.document.uri.fsPath;
 if(!v.workspace.isTrusted||!file||!hdl.test(file))return v.window.showWarningMessage('请在可信工作区打开 .v 或 .sv 文件');
 busy=true;
 try{
 const dir=p.dirname(file),t=op==='generate'?await createBench(file,ctx.workspaceState):await select(dir,p.basename(file),ctx.workspaceState,op==='pick');
 if(t)await v.window.withProgress({location:v.ProgressLocation.Notification,title:'仿真 '+t.top,cancellable:true},(_,token)=>simulate(dir,t,out,token));
 }catch(e){out.appendLine(e.message);out.show(true);v.window.showErrorMessage(e.message)}
 finally{busy=false}
 }));
};
exports.test={createBench,layout,simulate,select};
