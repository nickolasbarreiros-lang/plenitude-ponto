/*
 * Marcador de retorno do almoço.
 *
 * Retorno previsto = início REAL do almoço + duração do intervalo na jornada
 * do dia. É somente informativo: não bloqueia nem altera nenhuma marcação.
 * Usado por app.js (administrador) e por ponto-pin.js (funcionário).
 */
(function(){
'use strict';

let state=null;
let timer=null;

const nowMs=()=>(window.PlenitudeClock?.now?.()||new Date()).getTime();
const minuteOf=value=>Math.floor(new Date(value).getTime()/60000);
const clock=value=>new Date(value).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});

function toMinutes(value){
 const match=/^(\d{1,2}):(\d{2})/.exec(String(value||''));
 return match?Number(match[1])*60+Number(match[2]):null;
}

function duration(minutes){
 const hours=Math.floor(minutes/60),rest=minutes%60;
 if(!hours)return `${rest} min`;
 return rest?`${hours}h${String(rest).padStart(2,'0')}`:`${hours}h`;
}

/* rows: jornada semanal do banco (dia_semana ISO: segunda=1 ... domingo=7). */
function breakMinutes(rows,day){
 const [year,month,date]=String(day||'').split('-').map(Number);
 if(!year||!month||!date)return null;
 const weekday=new Date(year,month-1,date).getDay()||7;
 const row=(rows||[]).find(item=>Number(item.dia_semana)===weekday&&item.ativo!==false);
 const start=toMinutes(row?.inicio_intervalo),end=toMinutes(row?.fim_intervalo);
 return start!==null&&end!==null&&end>start?end-start:null;
}

/* Calcula o que mostrar; null quando não há o que informar. */
function describe({minutes,marks,now}){
 if(!minutes)return null;
 const find=type=>(marks||[]).find(mark=>mark.tipo===type);
 const lunch=find('inicio_intervalo'),back=find('fim_intervalo');

 if(!lunch){
  if(back||find('saida'))return null;
  return {phase:'before',label:'Almoço de hoje',value:duration(minutes),
   detail:'O horário de retorno aparece ao registrar a saída para o almoço.'};
 }

 const expected=new Date(lunch.registrado_em).getTime()+minutes*60000;
 const label=`Retorno previsto · almoço de ${duration(minutes)}`;
 const value=clock(expected);

 if(back){
  const difference=minuteOf(back.registrado_em)-minuteOf(expected);
  const comparison=difference===0
   ?'no horário'
   :`${duration(Math.abs(difference))} ${difference<0?'antes':'depois'}`;
  return {phase:'done',label,value,expected,
   detail:`Registrado às ${clock(back.registrado_em)} (${comparison})`};
 }

 if(find('saida'))return null;

 const remaining=expected-now;
 if(remaining>0){
  const left=Math.ceil(remaining/60000);
  return {phase:left<=5?'soon':'during',label,value,expected,
   detail:`${left===1?'Falta':'Faltam'} ${duration(left)}`};
 }

 const over=Math.floor(-remaining/60000);
 return {phase:'late',label,value,expected,
  detail:over?`${duration(over)} além do previsto`:'Hora de retornar'};
}

function setText(element,value){
 if(element&&element.textContent!==value)element.textContent=value;
}

function render(){
 const box=document.getElementById('lunch-marker');
 if(!box)return;
 const info=state?describe({...state,now:nowMs()}):null;

 box.hidden=!info;
 if(!info)return;

 box.dataset.phase=info.phase;
 setText(document.getElementById('lunch-marker-label'),info.label);
 setText(document.getElementById('lunch-marker-value'),info.value);
 setText(document.getElementById('lunch-marker-detail'),info.detail);

 if(['during','soon','late'].includes(info.phase)){
  setText(document.querySelector('#punch-steps .punch-step:nth-child(3) small'),`Previsto ${info.value}`);
 }
}

function clear(){
 state=null;
 clearInterval(timer);
 timer=null;
 render();
}

function show({rows,day,marks}){
 state={minutes:breakMinutes(rows,day),marks:marks||[]};
 render();
 if(!timer)timer=setInterval(render,1000);
}

window.PlenitudeLunchMarker=Object.freeze({show,clear,describe,breakMinutes});
})();
