'use strict';
function explain({mod,ps,clk,resets,data,bits,tb,enable,low}){
 const output=ps.filter(x=>x.dir==='output');
 const names=xs=>xs.map(x=>x.name+(x.range?x.range.trim():'')).join('、');
 const start=resets.length?22:0;
 const method=[],watch=[],limits=['说明对应生成时的代码。测试文件只施加输入、记录波形，不会自动判分。'];
 let what,finish;
 if(resets.length){
  for(const x of resets)method.push('0～22 ns 将 '+x.name+' 置为 '+(low(x)?'0':'1')+'，22 ns 改为 '+(low(x)?'1':'0')+' 并保持。');
  watch.push('对照复位前后输出。复位极性按名称推测，请核对设计中的 if 条件。');
 }
 if(clk){
  const t=start+1;
  finish=t+1280;
  what='观察 '+names(output)+' 如何随时钟'+(data.length?'和输入变化':'推进')+'。';
  method.unshift(clk.name+' 从 0 开始，#5 表示每隔 5 ns 翻转一次。上升沿在 5、15、25 ns …，下降沿在 10、20、30 ns …。');
  method.push(t+' ns 开始循环 32 轮，每轮 #40 等待 40 ns，相当于 4 个时钟周期，共观察 128 个周期。');
  const ens=data.filter(enable),rand=data.filter(x=>!enable(x));
  if(ens.length){
   method.push(names(ens)+' 初始为 1，第 3 轮（'+(t+80)+'～'+(t+120)+' ns）为 0，之后恢复为 1。');
   watch.push('如果使能高电平有效，看看使能为 0 的四个周期内，计数值是否保持不变。');
  }
  if(rand.length)method.push(names(rand)+' 初始为 0，从 '+t+' ns 起每 40 ns 随机赋值一次，连续两轮可能相同。');
  watch.push('设计中 posedge 看上升沿，negedge 看下降沿。把光标放在有效边沿两侧，比较输出。');
  if(output.some(x=>x.name==='light')&&output.some(x=>x.name==='countdown'))watch.push('交通灯重点看 countdown 从 1 跳到新数值的时刻。按 A 卷要求，第 30、40、60 个有效沿应分别切换到黄灯 010、红灯 100、绿灯 001（假设从绿灯 30 开始且无复位）。');
  if(!resets.length)limits.push('没有施加复位。若寄存器一直显示 X，请检查设计是否设置了初值或使用了其他复位名称。');
 }else if(bits){
  const all=bits<=10,n=all?2**bits:128;
  finish=start+n*10;
  what='改变 '+names(data)+'，观察 '+names(output)+'，采用'+(all?'全部 '+n+' 种数据组合':'128 轮随机取样')+'。';
  method.push('未识别到时钟。'+start+' ns 开始，每组输入保持 10 ns。');
  if(all){
   const fmt=i=>i.toString(2).padStart(bits,'0');
   method.push('按 {'+data.map(x=>x.name).join(', ')+'} 的顺序拼成 '+bits+' 位，最右边是低位。依次输入 '+Array.from({length:Math.min(n,4)},(_,i)=>fmt(i)).join('、')+(n>4?' … '+fmt(n-1):'')+'。');
   watch.push('可在 '+(start+5)+' ns 和 '+(finish-5)+' ns 分别核对全 0、全 1 时的输出，再逐行对照真值表。');
  }else method.push('每个数据端口用 $urandom 赋值，可能重复，没有穷举所有组合。');
  if(resets.length)limits.push('复位信号单独控制，不参与数据组合。');
 }else{
  finish=start+100;what='观察 '+names(output)+' 的初始变化。';method.push('没有可轮换的数据输入，最后等待 100 ns。');
 }
 if(data.some(x=>x.width>32))limits.push('随机数只有 32 位，超过 32 位的输入未覆盖全部高位。');
 method.push('计划在 '+finish+' ns 执行 $finish。波形文件为 '+tb+'.vcd。');
 if(!watch.length)watch.push('在每次输入变化后等待输出稳定，再与题目要求比较。');
 return [['测什么',[what]],['怎么测',method],['怎么看波形',watch],['测试范围',limits]];
}
function render(title,sections){
 const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><style>body{max-width:690px;margin:auto;padding:24px;line-height:1.7;overflow-wrap:anywhere}header{color:var(--vscode-textLink-foreground)}h1{font-size:1.35em}h2{font-size:1.1em;margin-top:22px}p{margin:7px 0}section{border-top:1px solid var(--vscode-panel-border);margin-top:18px}section:last-child{color:var(--vscode-descriptionForeground)}</style><header>自动生成 · 仿真说明</header><h1>'+esc(title)+'</h1>'+sections.map(([heading,lines],i)=>'<section><h2>0'+(i+1)+'　'+heading+'</h2>'+lines.map(x=>'<p>'+esc(x)+'</p>').join('')+'</section>').join('')+'</html>';
}
module.exports={explain,render};
