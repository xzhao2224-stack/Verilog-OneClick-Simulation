'use strict';
const id=/^[a-zA-Z_]\w*$/;
function modules(src){
 const s=src.replace(/"(?:\\.|[^"\\])*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,' ');
 return Array.from(s.matchAll(/\bmodule\s+([a-zA-Z_]\w*)\b([\s\S]*?)\bendmodule\b/g),m=>({label:m[1],body:m[2]}));
}
function ports(mod){
 const fail=()=>{throw Error('仅支持普通 input/output 和固定数字位宽。请检查端口声明，复杂模块请用手写测试文件。')};
 const semi=mod.body.indexOf(';');
 let header=mod.body.slice(0,semi).trim();
 if(header.startsWith('#')){
  header=header.slice(1).trim();let n=0,i=0;
  if(header[0]!=='(')fail();
  do{if(header[i]==='(')n++;if(header[i]===')')n--;i++}while(n&&i<header.length);
  header=header.slice(i).trim();
 }
 if(semi<0||!header.startsWith('(')||!header.endsWith(')'))fail();
 const list=header.slice(1,-1).trim();
 const ansi=/\b(input|output|inout)\b/.test(list);
 const groups=ansi?[list]:Array.from(mod.body.slice(semi+1).matchAll(/\b(?:input|output|inout)\b[^;]+;/g),m=>m[0].slice(0,-1));
 const result=[];
 for(const g of groups){
 let dir,range,width;
 for(let part of g.split(',')){
 part=part.trim();
 const m=part.match(/^(input|output)\s*((?:(?:wire|logic|reg|signed|unsigned)\b\s*)*)(?:\[\s*(\d+)\s*:\s*(\d+)\s*\]\s*)?([a-zA-Z_]\w*)$/);
 if(m&&/^(input|output)\b/.test(part)){
 dir=m[1];range=m[3]?'['+m[3]+':'+m[4]+'] ':'';width=m[3]?Math.abs(+m[3]-m[4])+1:1;part=m[5];
 }
 if(!dir||!id.test(part)||width>1024||result.some(x=>x.name===part))fail();
 result.push({name:part,dir,range,width});
 }}
 if(!ansi){
 const names=list.split(',').map(x=>x.trim());
 if(result.length!==names.length||result.some(x=>!names.includes(x.name)))fail();
 }
 if(!result.some(x=>x.dir==='output'))fail();
 return result;
}
function generate(mod){
 const ps=ports(mod),inputs=ps.filter(x=>x.dir==='input');
 const clks=inputs.filter(x=>/^(?:i_)?(?:clk|clock|cp)(?:_i|\d+|_\d+\w*)?$/i.test(x.name));
 if(clks.length>1||clks.some(x=>x.width!==1))throw Error('多时钟或总线时钟需手写测试文件');
 const clk=clks[0];
 const resets=inputs.filter(x=>x.width===1&&/^(?:i_)?(?:a?rst|reset|clear|clr)(?:_?n|_?b|_?l)?(?:_i)?$/i.test(x.name));
 const data=inputs.filter(x=>x!==clk&&!resets.includes(x));
 const bits=data.reduce((a,x)=>a+x.width,0);
 const enable=x=>/^(?:en|enable|ce)$/i.test(x.name);
 const low=r=>/(n|_b|_l)(?:_i)?$/i.test(r.name);
 const tb='tb_'+mod.label;
 const names=new Set(ps.map(x=>x.name));
 function unique(x){while(names.has(x))x+='_';names.add(x);return x}
 const i=unique('tb_index'),dut=unique('dut');
 const lines=['\x60timescale 1ns/1ps','module '+tb+';','    // 自动生成的基础激励，可按题意修改'];
 for(const x of ps)lines.push('    '+(x.dir==='input'?'reg ':'wire ')+x.range+x.name+';');
 lines.push('    integer '+i+';','','    '+mod.label+' '+dut+' (',ps.map(x=>'        .'+x.name+'('+x.name+')').join(',\n'),'    );','');
 if(clk)lines.push('    // 10 ns 时钟周期','    always #5 '+clk.name+' = ~'+clk.name+';','');
 lines.push('    initial begin','        $dumpfile("'+tb+'.vcd");','        $dumpvars(0, '+tb+');');
 const reset=(r,on)=>'        '+r.name+' = 1\'b'+Number(on!==low(r))+';';
 if(clk)lines.push('        '+clk.name+' = 0;');
 for(const x of data)lines.push('        '+x.name+' = '+(enable(x)?1:0)+';');
 if(resets.length)lines.push(...resets.map(x=>reset(x,true)),'        #22;',...resets.map(x=>reset(x,false)));
 if(clk){
 lines.push('        // 每组数据保持四个周期，避开时钟边沿改变输入','        #1;','        for ('+i+' = 0; '+i+' < 32; '+i+' = '+i+' + 1) begin');
 for(const x of data)lines.push('            '+x.name+' = '+(enable(x)?'('+i+' != 2)':x.width===1?'$urandom_range(1,0)':'$urandom')+';');
 lines.push('            #40;','        end');
 }else if(bits){
 const count=bits<=10?2**bits:128;
 lines.push('        for ('+i+' = 0; '+i+' < '+count+'; '+i+' = '+i+' + 1) begin');
 if(bits<=10)lines.push('            {'+data.map(x=>x.name).join(', ')+'} = '+i+';');
 else for(const x of data)lines.push('            '+x.name+' = $urandom;');
 lines.push('            #10;','        end');
 }else lines.push('        #100;');
 lines.push('        $finish;','    end','endmodule','');
 const guide=require('./guide').explain({mod,ps,clk,resets,data,bits,tb,enable,low});
 lines.splice(1,0,...guide.flatMap(([heading,items])=>['// 【'+heading+'】',...items.map(x=>'// '+x)]));
 return {top:tb,guide,code:lines.join('\n')};
}
module.exports={modules,generate,ports};
