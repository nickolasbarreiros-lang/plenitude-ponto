console.info('[Plenitude Ponto RC6.6.3] app.js carregado.');
const defaultSchedule=[
  {dia:'Segunda',entrada:'09:00',almoco:'13:00',retorno:'13:30',saida:'19:00'},
  {dia:'Terça',entrada:'09:00',almoco:'13:00',retorno:'13:30',saida:'19:00'},
  {dia:'Quarta',entrada:'09:00',almoco:'13:00',retorno:'13:30',saida:'18:00'},
  {dia:'Quinta',entrada:'09:00',almoco:'13:00',retorno:'13:30',saida:'18:30'},
  {dia:'Sexta',entrada:'09:00',almoco:'13:00',retorno:'13:30',saida:'17:00'},
  {dia:'Sábado',entrada:'',almoco:'',retorno:'',saida:''},
  {dia:'Domingo',entrada:'',almoco:'',retorno:'',saida:''}
];
const punchLabels=['Entrada','Início do almoço','Retorno do almoço','Saída'];
const STORAGE={theme:'plenitudeTheme'};
let DB_STATE={profile:null,employees:[],employee:null,schedule:[]};
const dayNames=['Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo'];
function dbScheduleToUi(rows){const byDay=new Map((rows||[]).map(r=>[r.dia_semana,r]));return dayNames.map((dia,i)=>{const r=byDay.get(i+1);return r?{dia,entrada:r.entrada?.slice(0,5)||'',almoco:r.inicio_intervalo?.slice(0,5)||'',retorno:r.fim_intervalo?.slice(0,5)||'',saida:r.saida?.slice(0,5)||''}:defaultSchedule[i]});}
function errorText(error){const m=String(error?.message||error||'');if(m.includes('duplicate key'))return 'Já existe um cadastro com este CPF ou matrícula.';if(m.includes('row-level security'))return 'Seu usuário não tem permissão para esta operação.';if(m.includes('Failed to fetch'))return 'Não foi possível conectar ao banco de dados.';return m||'Ocorreu um erro inesperado.';}


async function requireAuth(roles=null){return window.PlenitudeAuth.requireAccess({roles})}
function localDateKey(d=new Date()){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function minutes(a,b){if(!a||!b)return 0;const [h1,m1]=a.split(':').map(Number),[h2,m2]=b.split(':').map(Number);return(h2*60+m2)-(h1*60+m1)}
function totalDay(s){return s?minutes(s.entrada,s.almoco)+minutes(s.retorno,s.saida):0}
function fmtMinutes(value){const n=Math.max(0,Math.round(value||0)),h=Math.floor(n/60),m=n%60;return`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`}
function signedMinutes(value){return`${value>=0?'+':'−'}${fmtMinutes(Math.abs(value))}`}
function dateFromKey(k){const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)}
function calcPunchDay(p,s){
  if(!p||p.length<4)return null;
  const worked=minutes(p[0],p[1])+minutes(p[2],p[3]);
  const expected=s?totalDay(s):0;
  return{worked,expected,diff:worked-expected,scheduled:!!s};
}
function toast(message,type='ok'){let box=document.querySelector('.toast');if(!box){box=document.createElement('div');box.className='toast';document.body.appendChild(box)}box.className=`toast show ${type}`;box.textContent=message;clearTimeout(box._timer);box._timer=setTimeout(()=>box.classList.remove('show'),2600)}
function applyTheme(theme){document.documentElement.dataset.theme=theme;localStorage.setItem(STORAGE.theme,theme);const btn=document.getElementById('theme-toggle');if(btn)btn.textContent=theme==='dark'?'☀':'◐'}
async function initCommon(roles=null){const context=await requireAuth(roles);if(!context)return null;const session=context.session;const theme=localStorage.getItem(STORAGE.theme)||'light';applyTheme(theme);const logout=document.getElementById('sair');if(logout)logout.onclick=async()=>{logout.disabled=true;try{await window.PlenitudeAuth.signOut()}catch(error){logout.disabled=false;toast('Não foi possível sair do sistema.','warn')}};if(!document.getElementById('theme-toggle')){const b=document.createElement('button');b.id='theme-toggle';b.className='theme-toggle';b.type='button';b.title='Alternar tema';b.onclick=()=>applyTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');document.body.appendChild(b)} return context; }

function escapeHtml(value){
  return String(value??'')
    .replaceAll('&','&amp;')
    .replaceAll('<','&lt;')
    .replaceAll('>','&gt;')
    .replaceAll('"','&quot;')
    .replaceAll("'",'&#039;');
}

function addMinutesToClock(clock,minutes){
  const [hour,minute]=String(clock||'00:00').split(':').map(Number);
  const total=((hour*60+minute+Number(minutes||0))%(24*60)+(24*60))%(24*60);
  return `${String(Math.floor(total/60)).padStart(2,'0')}:${String(total%60).padStart(2,'0')}`;
}

function initDashboardShortcuts(){
  document.querySelectorAll('.dashboard-shortcut[data-href]').forEach(card=>{
    const open=()=>{
      if(card.classList.contains('is-opening'))return;
      card.classList.add('is-opening');
      window.location.href=card.dataset.href;
    };
    card.addEventListener('click',open);
    card.addEventListener('keydown',event=>{
      if(event.key==='Enter'||event.key===' '){
        event.preventDefault();
        open();
      }
    });
  });
}

async function initAdmin(){
  const context=await initCommon(['administrador']);if(!context)return;
  const session=context.session;
  initDashboardShortcuts();

  try{
    const [profile,companyPolicies]=await Promise.all([
      window.PlenitudeDB.profile(),
      window.PlenitudeDB.companyPolicies()
    ]);
    const employees=profile.papel==='administrador'?await window.PlenitudeDB.employees():[];
    const activeEmployees=employees.filter(employee=>
      employee &&
      employee.ativo===true &&
      String(employee.status||'ativo').toLowerCase()==='ativo' &&
      employee.acesso_ponto_ativo!==false
    );

    DB_STATE.profile=profile;
    DB_STATE.employees=employees;

    const savedEmployeeId=localStorage.getItem('plenitude-dashboard-employee');
    DB_STATE.employee=activeEmployees.find(e=>e.id===savedEmployeeId)||activeEmployees[0]||null;

    document.getElementById('saudacao-admin').textContent=profile.nome||session.user.email||'Administrador';
    document.getElementById('data-atual').textContent=new Intl.DateTimeFormat('pt-BR',{dateStyle:'full'}).format(new Date());
    document.getElementById('total-func').textContent=String(activeEmployees.length);

    const today=localDateKey();
    const allTodayMarks=await window.PlenitudeDB.marksForRange(today,today);
    window.__plenitudeTodayMarks=allTodayMarks;
    const tolerance=Number(companyPolicies.tolerancia_entrada_minutos??0);

    let presentCount=0,lunchCount=0;
    const lateDetails=[];

    for(const employee of activeEmployees){
      const employeeMarks=allTodayMarks
        .filter(mark=>String(mark.funcionario_id)===String(employee.id))
        .sort((a,b)=>new Date(a.registrado_em)-new Date(b.registrado_em));

      if(employeeMarks.length)presentCount++;
      if(employeeMarks.length===2)lunchCount++;

      if(!employeeMarks.length)continue;

      try{
        const rows=await window.PlenitudeDB.schedules(employee.id);
        const schedule=dbScheduleToUi(rows);
        const planned=scheduleForDateFrom(schedule,new Date());
        if(!planned?.entrada)continue;

        const actual=new Date(employeeMarks[0].registrado_em);
        const [hour,minute]=planned.entrada.split(':').map(Number);
        const plannedDate=new Date(actual);
        plannedDate.setHours(hour,minute,0,0);

        const delayMinutes=Math.max(
          0,
          Math.floor((actual.getTime()-plannedDate.getTime())/60000)-tolerance
        );

        if(delayMinutes>0){
          lateDetails.push({
            employeeId:employee.id,
            name:employee.nome,
            planned:planned.entrada,
            limit:addMinutesToClock(planned.entrada,tolerance),
            actual:new Intl.DateTimeFormat('pt-BR',{
              hour:'2-digit',
              minute:'2-digit',
              hour12:false
            }).format(actual),
            considered:delayMinutes
          });
        }
      }catch(error){
        console.warn('Não foi possível calcular atraso de',employee.nome,error);
      }
    }

    const lateCount=lateDetails.length;

    document.getElementById('presentes-hoje').textContent=String(presentCount);
    document.getElementById('em-almoco').textContent=String(lunchCount);
    document.getElementById('ausentes-hoje').textContent=String(Math.max(0,activeEmployees.length-presentCount));
    document.getElementById('atrasos-hoje').textContent=String(lateCount);

    const select=document.getElementById('dashboard-employee-global');
    select.innerHTML=activeEmployees.map(employee=>
      `<option value="${escapeHtml(employee.id)}" ${DB_STATE.employee?.id===employee.id?'selected':''}>${escapeHtml(employee.nome)}</option>`
    ).join('');

    select.onchange=async()=>{
      DB_STATE.employee=activeEmployees.find(employee=>employee.id===select.value)||null;
      if(DB_STATE.employee)localStorage.setItem('plenitude-dashboard-employee',DB_STATE.employee.id);
      await refreshSelectedEmployeeDashboard();
    };

    await renderSmartDashboard(activeEmployees,lateDetails,tolerance);
    await refreshSelectedEmployeeDashboard();
  }catch(error){
    toast(errorText(error),'warn');
    console.error(error);
  }
}

async function refreshSelectedEmployeeDashboard(){
  const employee=DB_STATE.employee;
  const today=localDateKey();
  const timeline=document.getElementById('marcacoes-hoje');
  const indicators=document.getElementById('daily-indicators');

  if(!employee){
    document.getElementById('analysis-matricula').textContent='—';
    document.getElementById('analysis-cargo').textContent='—';
    document.getElementById('analysis-status').textContent='Nenhum funcionário';
    timeline.classList.add('empty');
    timeline.innerHTML='<div class="empty-state"><div class="icon">👤</div><strong>Nenhum funcionário selecionado</strong><span>Cadastre ou ative um funcionário.</span></div>';
    document.getElementById('resumo-jornada').innerHTML='<div class="mini-empty">Nenhum funcionário disponível.</div>';
    document.getElementById('grafico-semana').innerHTML='';
    document.getElementById('grafico-mensal').innerHTML='';
    document.getElementById('saldo-mes').textContent='+00:00';
    const accumulatedEmpty=document.getElementById('saldo-acumulado');
    if(accumulatedEmpty)accumulatedEmpty.textContent='+00:00';
    if(indicators)indicators.innerHTML='';
    return;
  }

  const selectedId=employee.id;
  document.getElementById('analysis-matricula').textContent=employee.matricula||'—';
  document.getElementById('analysis-cargo').textContent=employee.cargo||'Não informado';
  document.getElementById('analysis-status').textContent=employee.ativo===false?'Inativo':'Ativo';

  const reportQuery=`?funcionario=${encodeURIComponent(selectedId)}`;
  const pointQuery=`?funcionario=${encodeURIComponent(selectedId)}`;
  const dashboardPointLink=document.getElementById('dashboard-open-point');
  const sidebarPointLink=document.querySelector('a[data-page="ponto"]');

  if(dashboardPointLink)dashboardPointLink.href=`ponto.html${pointQuery}`;
  if(sidebarPointLink)sidebarPointLink.href=`ponto.html${pointQuery}`;

  const weekLink=document.getElementById('week-report-link');
  const monthLink=document.getElementById('month-report-link');
  const scheduleLink=document.getElementById('schedule-edit-link');
  if(weekLink)weekLink.href=`relatorios.html${reportQuery}`;
  if(monthLink)monthLink.href=`relatorios.html${reportQuery}`;
  if(scheduleLink)scheduleLink.href=`jornada.html${reportQuery}`;

  const scheduleRows=await window.PlenitudeDB.schedules(selectedId);
  if(DB_STATE.employee?.id!==selectedId)return;
  const selectedSchedule=dbScheduleToUi(scheduleRows);
  DB_STATE.schedule=selectedSchedule;

  // A consulta é refeita em cada troca para não reutilizar dados antigos do painel.
  const todayMarks=(await window.PlenitudeDB.marksForRange(today,today))
    .filter(mark=>mark.funcionario_id===selectedId)
    .sort((a,b)=>new Date(a.registrado_em)-new Date(b.registrado_em));

  if(DB_STATE.employee?.id!==selectedId)return;

  const times=todayMarks.map(mark=>
    new Date(mark.registrado_em).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})
  );

  if(times.length){
    timeline.classList.remove('empty');
    timeline.innerHTML=times.map((time,index)=>`
      <div class="timeline-item">
        <span><i>${index+1}</i>${punchLabels[index]||'Marcação'}</span>
        <strong>${time}</strong>
      </div>`).join('');
  }else{
    timeline.classList.add('empty');
    timeline.innerHTML='<div class="empty-state"><div class="icon">🕘</div><strong>Nenhuma marcação registrada hoje</strong><span>Existem dados históricos nos gráficos abaixo quando houver registros em outras datas.</span></div>';
  }

  const max=Math.max(...selectedSchedule.map(totalDay),1);
  document.getElementById('resumo-jornada').innerHTML=[selectedSchedule[6],...selectedSchedule.slice(0,6)].map(item=>{
    const working=totalDay(item)>0;
    return `<div class="schedule-row-v4${working?'':' schedule-day-off'}">
      <span class="schedule-day">${item.dia.slice(0,3)}</span>
      <div class="schedule-line">${working?`<span style="width:${Math.round(totalDay(item)/max*100)}%"></span>`:''}</div>
      <strong class="schedule-time">${working?`${item.entrada}–${item.saida}`:'Folga'}</strong>
      <small class="schedule-break">${working&&item.almoco&&item.retorno?`Intervalo ${item.almoco}–${item.retorno}`:working?'Sem intervalo':'Sem expediente'}</small>
    </div>`;
  }).join('');

  const plannedToday=scheduleForDateFrom(selectedSchedule,new Date());
  const next=times.length<4?punchLabels[times.length]:'Concluído';

  // Busca o registro histórico mais recente para diferenciar "hoje vazio" de "sem dados".
  const lookbackStart=new Date();
  lookbackStart.setDate(lookbackStart.getDate()-30);
  const recentMarks=(await window.PlenitudeDB.marksForRange(localDateKey(lookbackStart),today))
    .filter(mark=>mark.funcionario_id===selectedId)
    .sort((a,b)=>new Date(b.registrado_em)-new Date(a.registrado_em));
  const latestHistorical=recentMarks[0]||null;
  const latestHistoricalText=latestHistorical
    ? `${new Date(latestHistorical.registrado_em).toLocaleDateString('pt-BR')} ${new Date(latestHistorical.registrado_em).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}`
    : '—';

  if(indicators)indicators.innerHTML=`
    <article><span>Entrada prevista hoje</span><strong>${plannedToday?.entrada||'Sem jornada'}</strong></article>
    <article><span>Última marcação hoje</span><strong>${times.at(-1)||'—'}</strong></article>
    <article><span>Próxima etapa hoje</span><strong>${times.length?next:'Entrada'}</strong></article>
    <article><span>Último registro em 30 dias</span><strong>${latestHistoricalText}</strong></article>`;

  const monthStart=`${today.slice(0,7)}-01`;
  const monthEnd=new Date(new Date().getFullYear(),new Date().getMonth()+1,0);
  let monthBalance=0;
  let accumulatedBalance=0;
  try{
    const [bank,accumulated]=await Promise.all([
      window.PlenitudeDB.bankHours(
        selectedId,
        monthStart,
        localDateKey(monthEnd)
      ),
      window.PlenitudeDB.accumulatedBankHours(
        selectedId,
        Number(today.slice(0,4)),
        Number(today.slice(5,7))
      )
    ]);

    monthBalance=Number(bank?.resumo?.saldo_minutos||0);
    accumulatedBalance=Number(
      accumulated?.saldo_acumulado_minutos??monthBalance
    );

    const accumulatedCard=document.getElementById('saldo-acumulado');
    if(accumulatedCard){
      accumulatedCard.title=
        `Saldo anterior consolidado: ${signedMinutes(Number(accumulated?.saldo_anterior_minutos||0))} | `+
        `Competência atual: ${signedMinutes(Number(accumulated?.saldo_competencia_minutos||0))}`;
    }
  }catch(error){
    console.warn('Banco de horas acumulado indisponível',error);
    accumulatedBalance=monthBalance;
  }

  if(DB_STATE.employee?.id!==selectedId)return;
  document.getElementById('saldo-mes').textContent=signedMinutes(monthBalance);
  const accumulatedCard=document.getElementById('saldo-acumulado');
  if(accumulatedCard)accumulatedCard.textContent=signedMinutes(accumulatedBalance);

  await Promise.all([
    renderWeekChartDB(selectedId,selectedSchedule),
    renderMonthOverview(employee)
  ]);
}

function setOperationalCardState(id,value,state='normal',options={}){const card=document.getElementById(id);if(!card)return;card.classList.remove('metric-state-normal','metric-state-ok','metric-state-info','metric-state-warning','metric-state-danger','metric-state-critical','metric-state-pulse');const numeric=Number(value||0);const resolved=typeof state==='function'?state(numeric):state;card.classList.add(`metric-state-${resolved}`);if(options.pulse&&numeric>0)card.classList.add('metric-state-pulse');}
function updateOperationalDashboardCards({presentCount,lunchCount,absentCount,lateCount,adjustmentCount,journeyCount,returnCount}){setOperationalCardState('metric-presentes',presentCount,presentCount>0?'ok':'normal');setOperationalCardState('metric-almoco',lunchCount,lunchCount>0?'info':'normal');setOperationalCardState('metric-ausentes',absentCount,absentCount>=2?'danger':absentCount===1?'warning':'normal',{pulse:absentCount>0});setOperationalCardState('metric-atrasos',lateCount,lateCount>=2?'danger':lateCount===1?'warning':'normal',{pulse:lateCount>0});const actionable=Number(adjustmentCount||0)+Number(journeyCount||0)+Number(returnCount||0);const card=document.getElementById('metric-ajustes');const val=document.getElementById('ajustes-pendentes');if(val)val.textContent=String(actionable);if(card?.querySelector('span'))card.querySelector('span').textContent='Pendências';if(card?.querySelector('small'))card.querySelector('small').textContent=actionable?'Exigem atenção do gestor':'Nenhuma ação pendente';setOperationalCardState('metric-ajustes',actionable,actionable>=3?'critical':actionable>0?'danger':'normal',{pulse:actionable>0});const badge=document.getElementById('sidebar-ajustes-badge');if(badge){badge.textContent=String(actionable);badge.hidden=actionable===0;}return actionable;}
async function renderSmartDashboard(activeEmployees,lateDetails,tolerance){
  const lateCount=Array.isArray(lateDetails)?lateDetails.length:0;
  /*
   * RC5.74 — fonte operacional restrita aos funcionários ativos.
   *
   * As RPCs históricas podem devolver ocorrências antigas de funcionários
   * desativados. O painel já recebe a relação correta de activeEmployees;
   * portanto, nenhuma ocorrência externa a essa relação pode ser contada ou
   * exibida.
   */
  const activeEmployeeIds=new Set(
    (activeEmployees||[])
      .filter(employee=>
        employee &&
        employee.ativo!==false &&
        String(employee.status||'ativo').toLowerCase()!=='inativo' &&
        employee.acesso_ponto_ativo!==false
      )
      .map(employee=>String(employee.id))
  );

  const belongsToActiveEmployee=item=>
    activeEmployeeIds.has(
      String(item?.funcionario_id||item?.employee_id||'')
    );

  let pending=[];
  try{
    pending=(await window.PlenitudeDB.adminAdjustmentRequests('pendente'))
      .filter(belongsToActiveEmployee);
  }catch(e){console.warn('Ajustes pendentes indisponíveis',e)}
  const pendingCount=pending.length;
  const notes=[];
  let journeyPendencies=[];
  try{
    /*
     * A atualização continua sendo executada para os funcionários ativos,
     * mas qualquer linha histórica devolvida pela RPC é descartada logo após.
     */
    await window.PlenitudeDB.refreshJourneyPendenciesAdmin();
    journeyPendencies=(await window.PlenitudeDB.journeyPendenciesAdmin())
      .filter(belongsToActiveEmployee);
  }catch(error){
    console.warn('Pendências de jornada indisponíveis',error);
  }

  /*
   * Uma jornada incompleta deixa de ser contada separadamente quando já existe
   * uma solicitação pendente para o mesmo funcionário, data e marcação.
   * Assim, o painel mostra uma única ação necessária, e não duas.
   */
  const pendingAdjustmentKeys=new Set(
    pending.map(item=>[
      String(item.funcionario_id||''),
      String(item.data_marcacao||''),
      String(item.tipo_marcacao||'')
    ].join('|'))
  );

  journeyPendencies=journeyPendencies.filter(item=>{
    const exactKey=[
      String(item.funcionario_id||''),
      String(item.data_local||''),
      String(item.marcacao_faltante||'')
    ].join('|');

    if(pendingAdjustmentKeys.has(exactKey))return false;

    /*
     * Compatibilidade com versões antigas em que a solicitação não retornava
     * o tipo da marcação de forma consistente: funcionário + data já bastam.
     */
    return !pending.some(request=>
      String(request.funcionario_id||'')===String(item.funcionario_id||'')&&
      String(request.data_marcacao||'')===String(item.data_local||'')
    );
  });

  if(journeyPendencies.length){
    const oldest=journeyPendencies[0];
    const date=new Date(`${oldest.data_local}T12:00:00`).toLocaleDateString('pt-BR');

    notes.push({
      type:'danger',
      icon:'⚠',
      title:`${journeyPendencies.length} jornada${journeyPendencies.length===1?'':'s'} incompleta${journeyPendencies.length===1?'':'s'}`,
      text:`Mais antiga: ${oldest.funcionario_nome}, ${date}. Faltou ${String(oldest.marcacao_faltante_label||'marcação').toLowerCase()}.`,
      href:`relatorios.html?funcionario=${encodeURIComponent(oldest.funcionario_id)}&inicio=${oldest.data_local}&fim=${oldest.data_local}`,
      label:'Ver jornada'
    });
  }

  let returnPendencies=[];
  try{
    returnPendencies=(await window.PlenitudeDB.historicalReturnPendencies())
      .filter(belongsToActiveEmployee);
  }catch(error){console.warn('Pendências de retorno indisponíveis',error)}
  if(returnPendencies.length){
    const oldest=returnPendencies[0];
    notes.push({type:'danger',icon:'↩',title:`${returnPendencies.length} retorno${returnPendencies.length===1?'':'s'} temporário${returnPendencies.length===1?'':'s'} pendente${returnPendencies.length===1?'':'s'}`,text:`Pendência mais antiga: ${oldest.funcionario_nome}, ${new Date(oldest.data_local+'T12:00:00').toLocaleDateString('pt-BR')}.`,href:'movimentacoes.html?pendentes=1',label:'Regularizar'});
  }
  if(pendingCount)notes.push({type:'warn',icon:'✓',title:`${pendingCount} ajuste${pendingCount===1?'':'s'} pendente${pendingCount===1?'':'s'}`,text:'Solicitações aguardando aprovação ou rejeição.',href:'ajustes.html?status=pendente&fila=1',label:'Analisar'});
  if(lateCount){
    const first=lateDetails[0];
    notes.push({
      type:'danger',
      icon:'⏱',
      title:`${lateCount} atraso${lateCount===1?'':'s'} hoje`,
      text:first
        ?`${first.name}: prevista ${first.planned}, tolerância até ${first.limit}, registrada ${first.actual}. Atraso considerado: ${first.considered} minuto(s).`
        :`Entrada após a tolerância configurada de ${tolerance} minuto(s).`,
      href:'relatorios.html',
      label:'Detalhes'
    });
  }
  const absent=Math.max(
    0,
    Number(document.getElementById('ausentes-hoje')?.textContent||0)
  );
  if(absent)notes.push({type:'warn',icon:'○',title:`${absent} ausência${absent===1?'':'s'} hoje`,text:'Funcionários ativos ainda sem registro de entrada.',href:'ponto.html',label:'Ver ponto'});
  if(!notes.length)notes.push({type:'ok',icon:'●',title:'Tudo em ordem',text:'Nenhuma pendência operacional identificada neste momento.',href:'relatorios.html',label:'Relatórios'});
  const severityOrder={danger:0,warn:1,ok:2};notes.sort((a,b)=>(severityOrder[a.type]??9)-(severityOrder[b.type]??9));
  const alertCount=notes.filter(note=>note.type!=='ok').length;
  const actionableCount=updateOperationalDashboardCards({presentCount:Number(document.getElementById('presentes-hoje')?.textContent||0),lunchCount:Number(document.getElementById('em-almoco')?.textContent||0),absentCount:absent,lateCount,adjustmentCount:pendingCount,journeyCount:journeyPendencies.length,returnCount:returnPendencies.length});
  const box=document.getElementById('dashboard-notifications');const panel=box?.closest('.alert-panel');
  if(box)box.innerHTML=notes.map(note=>`
    <article class="dashboard-note ${escapeHtml(note.type)}">
      <span class="note-icon">${escapeHtml(note.icon)}</span>
      <div>
        <strong>${escapeHtml(note.title)}</strong>
        <small>${escapeHtml(note.text)}</small>
      </div>
      <a href="${escapeHtml(note.href)}">${escapeHtml(note.label)}</a>
    </article>
  `).join('');
  if(panel){panel.classList.toggle('has-operational-alerts',alertCount>0);panel.classList.toggle('has-critical-alerts',notes.some(note=>note.type==='danger'));}
  const count=document.getElementById('notification-count');if(count){count.textContent=String(alertCount);count.classList.toggle('has-alerts',alertCount>0);count.classList.toggle('is-critical',notes.some(note=>note.type==='danger'));count.title=alertCount?`${alertCount} grupo(s) de alerta e ${actionableCount} ação(ões) pendente(s)`:'Nenhuma notificação operacional';}
}

async function renderMonthOverview(employee){
  const el=document.getElementById('grafico-mensal');if(!el)return;
  if(!employee){
    el.innerHTML='<div class="dashboard-empty-note">Cadastre um funcionário para visualizar o gráfico.</div>';
    return;
  }

  const employeeId=employee.id;
  const end=new Date(),start=new Date(end);
  start.setDate(end.getDate()-29);

  const weekKey=date=>{const d=new Date(date);d.setDate(d.getDate()-d.getDay());return localDateKey(d);};
  const weeks=new Set();
  for(let i=0;i<30;i++){const d=new Date(start);d.setDate(start.getDate()+i);weeks.add(weekKey(d));}
  const [marks,weeklySchedules]=await Promise.all([
    window.PlenitudeDB.marksForRange(localDateKey(start),localDateKey(end)),
    Promise.all([...weeks].map(async key=>[key,dbScheduleToUi(await window.PlenitudeDB.schedules(employeeId,key))]))
  ]);
  const schedulesByWeek=new Map(weeklySchedules);
  const employeeMarks=marks.filter(mark=>mark.funcionario_id===employeeId);
  const days=[];
  let max=1;

  for(let i=0;i<30;i++){
    const date=new Date(start);
    date.setDate(start.getDate()+i);
    const key=localDateKey(date);
    const planned=scheduleForDateFrom(schedulesByWeek.get(weekKey(date)),date);

    const dayMarks=employeeMarks
      .filter(mark=>mark.data_local===key)
      .sort((a,b)=>new Date(a.registrado_em)-new Date(b.registrado_em));

    const punchTimes=dayMarks.map(mark=>
      new Date(mark.registrado_em).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})
    );

    const calculation=calcPunchDay(punchTimes,planned);
    const worked=calculation?.worked||0;
    const expected=planned?totalDay(planned):0;

    max=Math.max(max,worked,expected);

    days.push({
      date,
      worked,
      expected,
      scheduled:!!planned,
      count:punchTimes.length,
      absence:!!planned&&!punchTimes.length&&key<localDateKey(),
      partial:punchTimes.length>0&&punchTimes.length<4,
      extraDay:!planned&&punchTimes.length>=4
    });
  }

  el.innerHTML=days.map(day=>{
    let title;

    if(day.partial){
      title=`${day.date.toLocaleDateString('pt-BR')}: ${day.count} de 4 marcações — jornada incompleta`;
    }else if(day.extraDay){
      title=`${day.date.toLocaleDateString('pt-BR')}: ${fmtMinutes(day.worked)} trabalhadas em dia sem jornada prevista`;
    }else{
      title=`${day.date.toLocaleDateString('pt-BR')}: ${fmtMinutes(day.worked)} trabalhadas / ${fmtMinutes(day.expected)} previstas`;
    }

    const workedHeight=day.partial
      ? Math.max(12,day.count*18)
      : day.worked>0
        ? Math.max(8,Math.round(day.worked/max*100))
        : 2;

    const expectedHeight=day.expected>0
      ? Math.max(2,Math.round(day.expected/max*100))
      : 0;

    return `<div class="month-day
      ${day.date.getDay()===0||day.date.getDay()===6?'is-weekend':''}
      ${day.absence?'is-absence':''}
      ${day.partial?'is-partial':''}
      ${day.extraDay?'is-extra-day':''}"
      title="${title}">
      <div class="month-bars">
        <b style="height:${expectedHeight}%"></b>
        <i style="height:${workedHeight}%"></i>
      </div>
      <small>${String(day.date.getDate()).padStart(2,'0')}</small>
    </div>`;
  }).join('');
}
function scheduleForDateFrom(schedule,d){const i=(d.getDay()+6)%7;const item=schedule?.[i];return item&&totalDay(item)>0?item:null}
async function renderWeekChartDB(employeeId=DB_STATE.employee?.id,schedule=DB_STATE.schedule){
  const el=document.getElementById('grafico-semana');if(!el)return;
  if(!employeeId){
    el.innerHTML='<div class="dashboard-empty-note">Selecione um funcionário.</div>';
    return;
  }

  const now=new Date(),monday=new Date(now),delta=now.getDay();
  monday.setDate(now.getDate()-delta);
  const sunday=new Date(monday);
  sunday.setDate(monday.getDate()+6);

  const marks=(await window.PlenitudeDB.marksForRange(localDateKey(monday),localDateKey(sunday)))
    .filter(mark=>mark.funcionario_id===employeeId);

  const names=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
  const days=[];
  let max=1;

  for(let i=0;i<7;i++){
    const date=new Date(monday);
    date.setDate(monday.getDate()+i);
    const planned=scheduleForDateFrom(schedule,date);

    const dayMarks=marks
      .filter(mark=>mark.data_local===localDateKey(date))
      .sort((a,b)=>new Date(a.registrado_em)-new Date(b.registrado_em));

    const punchTimes=dayMarks.map(mark=>
      new Date(mark.registrado_em).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})
    );

    const calculation=calcPunchDay(punchTimes,planned);
    const worked=calculation?.worked||0;
    const expected=planned?totalDay(planned):0;
    max=Math.max(max,worked,expected);

    days.push({
      date,
      worked,
      expected,
      scheduled:!!planned,
      count:punchTimes.length,
      first:punchTimes[0]||null,
      complete:punchTimes.length>=4,
      extraDay:!planned&&punchTimes.length>=4,
      isToday:localDateKey(date)===localDateKey()
    });
  }

  el.innerHTML=days.map((day,index)=>{
    let value='—';
    let subtitle=day.scheduled?`Previsto ${fmtMinutes(day.expected)}`:'Sem jornada prevista';
    let state='is-empty';

    if(day.complete){
      value=fmtMinutes(day.worked);
      subtitle=day.extraDay?'Trabalho extra no dia':'Jornada concluída';
      state=day.extraDay?'is-extra-day':'is-complete';
    }else if(day.count){
      value=`${day.count}/4`;

      if(day.isToday){
        subtitle=`Em andamento · entrada ${day.first}`;
        state='is-partial';
      }else{
        subtitle=`Pendência · jornada incompleta`;
        state='is-pending';
      }
    }else if(day.isToday){
      subtitle=day.scheduled?'Aguardando marcação hoje':'Hoje sem jornada prevista';
      state='is-today-empty';
    }

    const expectedHeight=day.expected>0
      ? Math.round(day.expected/max*100)
      : 0;

    const workedHeight=day.complete
      ? Math.max(8,Math.round(day.worked/max*100))
      : day.count
        ? Math.max(12,day.count*18)
        : 4;

    return `<div class="chart-column ${state}" title="${day.date.toLocaleDateString('pt-BR')}">
      <div class="chart-value">${value}</div>
      <div class="chart-track">
        <div class="chart-target" style="height:${expectedHeight}%"></div>
        <div class="chart-bar" style="height:${workedHeight}%"></div>
      </div>
      <strong>${names[index]}</strong>
      <small>${subtitle}</small>
    </div>`;
  }).join('');
}

function setupEmployeePinEditor(){
  const edit=document.getElementById('editar-pin');
  const save=document.getElementById('salvar-pin');
  const cancel=document.getElementById('cancelar-pin');
  const area=document.getElementById('pin-edit-area');
  const generate=document.getElementById('gerar-pin');
  const pin=document.getElementById('func-pin');
  const confirmPin=document.getElementById('func-pin-confirm');
  const force=document.getElementById('exigir-troca-pin');
  const access=document.getElementById('acesso-pin-ativo');
  if(!edit||!save||!cancel||!area||!generate||!pin||!confirmPin)return;

  const setMode=(editing)=>{
    area.hidden=!editing;
    edit.hidden=editing;
    save.hidden=!editing;
    cancel.hidden=!editing;
    [pin,confirmPin,force,access,generate].forEach(el=>{if(el)el.disabled=!editing});
    if(editing){
      pin.value='';confirmPin.value='';
      requestAnimationFrame(()=>pin.focus());
    }else{
      pin.value='';confirmPin.value='';
      if(access)access.checked=DB_STATE.employee?.acesso_ponto_ativo!==false;
      if(force)force.checked=!!DB_STATE.employee?.exigir_troca_pin;
    }
  };

  edit.addEventListener('click',(event)=>{
    event.preventDefault();
    if(!DB_STATE.employee){toast('Salve os dados cadastrais antes de definir o PIN.','warn');return}
    setMode(true);
  });
  cancel.addEventListener('click',(event)=>{event.preventDefault();setMode(false)});
  generate.addEventListener('click',(event)=>{
    event.preventDefault();
    const value=String(Math.floor(1000+Math.random()*9000));
    pin.value=value;confirmPin.value=value;pin.type='text';confirmPin.type='text';
    toast(`PIN gerado: ${value}`);
  });
  save.addEventListener('click',async(event)=>{
    event.preventDefault();
    if(!DB_STATE.employee){toast('Salve os dados cadastrais antes de definir o PIN.','warn');return}
    const value=pin.value.trim(),confirmation=confirmPin.value.trim();
    if(!/^\d{4}$/.test(value)){toast('O PIN deve conter exatamente 4 números.','warn');return}
    if(value!==confirmation){toast('A confirmação do PIN não coincide.','warn');return}
    if(!confirm(`Confirmar alteração do PIN de ${DB_STATE.employee.nome} (matrícula ${DB_STATE.employee.matricula})?`))return;
    save.disabled=true;save.textContent='Salvando PIN...';
    try{
      const result=await window.PlenitudeDB.defineEmployeePin(DB_STATE.employee.id,value,!!force?.checked,access?.checked!==false);
      DB_STATE.employee={...DB_STATE.employee,...result,pin_configurado:true};
      setMode(false);
      await renderEmployee(DB_STATE.employee);
      toast(`PIN definido com sucesso para a matrícula ${result.matricula}.`);
    }catch(error){toast(errorText(error),'warn');console.error(error)}
    finally{save.disabled=false;save.textContent='Confirmar alteração do PIN'}
  });
  setMode(false);
}

async function initFuncionarios(){
  const context=await initCommon(['administrador']);if(!context)return;const session=context.session;
  setupEmployeePinEditor();
  const form=document.getElementById('func-form'),photoInput=document.getElementById('func-foto');
  if(photoInput)photoInput.onchange=async()=>{const file=photoInput.files?.[0];if(!file)return;try{window.__employeePhotoData=await resizeEmployeePhoto(file);window.__employeePhotoFileSelected=true;renderAvatar(window.__employeePhotoData,document.getElementById('nome').value);document.getElementById('foto-status').textContent='Nova foto pronta para envio.'}catch(error){toast(errorText(error),'warn')}};
  try{
    const employees=await window.PlenitudeDB.employees();
    DB_STATE.employees=employees;
    DB_STATE.employee=employees.find(item=>item.ativo!==false)||employees[0]||null;

    const employeeSelector=document.getElementById('employee-selector');
    const employeeFilter=document.getElementById('employee-status-filter');
    const refreshEmployeeOptions=(preferredId=null)=>{
      const mode=employeeFilter?.value||'ativos';
      const shown=DB_STATE.employees.filter(item=>mode==='todos'||(mode==='ativos'?item.ativo!==false:item.ativo===false));
      employeeSelector.innerHTML=shown.map(item=>`<option value="${item.id}">${item.nome} — ${item.matricula||'sem matrícula'}${item.ativo===false?' (inativo)':''}</option>`).join('');
      const chosen=shown.find(item=>item.id===preferredId)||shown[0]||null;
      DB_STATE.employee=chosen;
      if(chosen)employeeSelector.value=chosen.id;
      const badge=document.getElementById('func-status-top');
      if(badge)badge.textContent=`${shown.length} ${shown.length===1?'funcionário':'funcionários'} ${mode==='todos'?'cadastrados':mode}`;
      employeeSelector.disabled=!shown.length||creatingEmployee;
      return chosen;
    };
    let creatingEmployee=false;
    refreshEmployeeOptions(DB_STATE.employee?.id);
    employeeFilter?.addEventListener('change',async()=>{refreshEmployeeOptions();fillEmployeeForm(DB_STATE.employee);await renderEmployee(DB_STATE.employee);});

    const newButton=document.getElementById('novo-funcionario');
    const cancelButton=document.getElementById('cancelar-novo-funcionario');
    const setCreatingEmployee=async active=>{
      creatingEmployee=active;
      newButton.hidden=active;
      cancelButton.hidden=!active;
      employeeSelector.disabled=active;
      if(active){
        DB_STATE.employee=null;
        form.reset();
        fillEmployeeForm(null);
        document.getElementById('matricula').value='';
        document.getElementById('func-status').value='ativo';
        if(photoInput)photoInput.value='';
        await renderEmployee(null);
        document.getElementById('nome').focus();
      }else{
        DB_STATE.employee=refreshEmployeeOptions(employeeSelector.value);
        if(DB_STATE.employee)employeeSelector.value=DB_STATE.employee.id;
        fillEmployeeForm(DB_STATE.employee);
        await renderEmployee(DB_STATE.employee);
      }
    };
    newButton.addEventListener('click',()=>setCreatingEmployee(true));
    cancelButton.addEventListener('click',()=>setCreatingEmployee(false));
    employeeSelector.onchange=async()=>{
      if(creatingEmployee)return;
      DB_STATE.employee=DB_STATE.employees.find(item=>item.id===employeeSelector.value)||null;
      fillEmployeeForm(DB_STATE.employee);
      await renderEmployee(DB_STATE.employee);
      renderEmployeeActivity();
    };

    fillEmployeeForm(DB_STATE.employee);
    await renderEmployee(DB_STATE.employee);
    setupEmployeeActivityManagement();
    form.onsubmit=async e=>{e.preventDefault();const button=form.querySelector('button[type="submit"]');button.disabled=true;button.textContent='Salvando...';try{
      const values={nome:document.getElementById('nome').value.trim(),cpf:document.getElementById('cpf').value.replace(/\D/g,''),cargo:document.getElementById('cargo').value.trim(),admissao:document.getElementById('admissao').value,matricula:document.getElementById('matricula')?.value.trim()||null,status:document.getElementById('func-status').value,foto_url:DB_STATE.employee?.foto_url||null,codigo_qr:DB_STATE.employee?.codigo_qr||null};
      let saved=await window.PlenitudeDB.saveEmployee(values,creatingEmployee?null:(DB_STATE.employee?.id||null));
      if(window.__employeePhotoFileSelected&&window.__employeePhotoData){document.getElementById('foto-status').textContent='Enviando foto...';saved=await window.PlenitudeDB.uploadEmployeePhoto(saved.id,window.__employeePhotoData)}
      DB_STATE.employee=saved;
      const existingIndex=DB_STATE.employees.findIndex(item=>item.id===saved.id);
      if(existingIndex>=0)DB_STATE.employees[existingIndex]=saved;
      else DB_STATE.employees.push(saved);
      DB_STATE.employees.sort((a,b)=>Number(b.ativo===true)-Number(a.ativo===true)||a.nome.localeCompare(b.nome,'pt-BR'));
      if(employeeFilter)employeeFilter.value=saved.ativo===false?'inativos':'ativos';
      refreshEmployeeOptions(saved.id);
      creatingEmployee=false;
      newButton.hidden=false;cancelButton.hidden=true;employeeSelector.disabled=false;
      window.__employeePhotoFileSelected=false;window.__employeePhotoData=null;
      if(photoInput)photoInput.value='';fillEmployeeForm(saved);await renderEmployee(saved);
      toast('Funcionário salvo. Para novos funcionários, vincule um modelo de jornada com a data de vigência e configure o PIN.');
    }catch(error){toast(errorText(error),'warn');console.error(error)}finally{button.disabled=false;button.textContent='Salvar dados cadastrais'}};
    document.getElementById('remover-foto').onclick=async()=>{if(!DB_STATE.employee)return toast('Cadastre primeiro o funcionário.','warn');if(!confirm('Remover a foto deste funcionário?'))return;try{const saved=await window.PlenitudeDB.removeEmployeePhoto(DB_STATE.employee);DB_STATE.employee=saved;window.__employeePhotoData=null;window.__employeePhotoFileSelected=false;await renderEmployee(saved);document.getElementById('foto-status').textContent='Foto removida.';toast('Foto removida.')}catch(error){toast(errorText(error),'warn')}};
        document.getElementById('baixar-qr').onclick=downloadEmployeeQr;
    document.getElementById('imprimir-qr').onclick=printEmployeeQr;
  }catch(error){toast(errorText(error),'warn');console.error(error)}
}

function renderEmployeeActivity(){
 const employee=DB_STATE.employee;
 const badge=document.getElementById('employee-activity-badge');
 const keep=document.getElementById('deactivate-keep');
 const reset=document.getElementById('deactivate-reset');
 const reactivate=document.getElementById('reactivate-employee');

 if(!employee){
  if(badge)badge.textContent='Novo cadastro';
  if(keep)keep.disabled=true;if(reset)reset.disabled=true;if(reactivate)reactivate.disabled=true;
  return;
 }
 if(keep)keep.disabled=false;if(reset)reset.disabled=false;if(reactivate)reactivate.disabled=false;
 const inactive=employee.ativo===false||employee.status==='inativo';

 badge.textContent=inactive?'Inativo':'Ativo';
 badge.className=`employee-status ${inactive?'inativo':'ativo'}`;
 keep.disabled=inactive;
 reset.disabled=inactive;
 reactivate.hidden=!inactive;
}

function setupEmployeeActivityManagement(){
 const dialog=document.getElementById('employee-activity-dialog');
 const form=document.getElementById('employee-activity-form');
 let action='';

 function openActivity(nextAction){
  const employee=DB_STATE.employee;
  if(!employee)return toast('Selecione um funcionário.','warn');
  action=nextAction;
  const reset=action==='desativar_resetar';
  const reactivate=action==='reativar';

  document.getElementById('activity-dialog-level').textContent=
   reset?'DESATIVAÇÃO NÍVEL 2':reactivate?'REATIVAÇÃO':'DESATIVAÇÃO NÍVEL 1';
  document.getElementById('activity-dialog-title').textContent=
   reset?'Desativar e resetar dados':reactivate?'Reativar funcionário':'Desativar mantendo histórico';
  document.getElementById('activity-reset-fields').hidden=!reset;
  document.getElementById('activity-reason').value='';
  document.getElementById('activity-confirmation').value='';
  document.getElementById('activity-master-pin').value='';
  document.getElementById('activity-selected-employee').innerHTML=
   `<strong>${employee.nome}</strong><span>Matrícula ${employee.matricula||'—'}</span>`;
  const submit=document.getElementById('activity-submit');
  submit.textContent=reset?'Resetar e desativar':reactivate?'Reativar':'Desativar';
  submit.className=reset?'btn danger':'btn primary';
  dialog.showModal();
 }

 document.getElementById('deactivate-keep').onclick=()=>openActivity('desativar_manter');
 document.getElementById('deactivate-reset').onclick=()=>openActivity('desativar_resetar');
 document.getElementById('reactivate-employee').onclick=()=>openActivity('reativar');
 document.getElementById('activity-cancel').onclick=()=>dialog.close();

 form.onsubmit=async event=>{
  event.preventDefault();
  const employee=DB_STATE.employee;
  const reason=document.getElementById('activity-reason').value.trim();
  const submit=document.getElementById('activity-submit');

  if(reason.length<8)return toast('Informe um motivo com pelo menos 8 caracteres.','warn');

  submit.disabled=true;
  submit.setAttribute('aria-busy','true');

  try{
   const result=await window.PlenitudeDB.changeEmployeeActivity({
    employeeId:employee.id,
    action,
    reason,
    masterPin:document.getElementById('activity-master-pin').value||null,
    confirmation:document.getElementById('activity-confirmation').value||null
   });

   DB_STATE.employee={...employee,...result};
   const index=DB_STATE.employees.findIndex(item=>item.id===employee.id);
   DB_STATE.employees[index]=DB_STATE.employee;

   dialog.close();
   fillEmployeeForm(DB_STATE.employee);
   await renderEmployee(DB_STATE.employee);
   renderEmployeeActivity();

   document.getElementById('employee-status-filter')?.dispatchEvent(new Event('change'));
   const option=document.querySelector(`#employee-selector option[value="${employee.id}"]`);
   if(option)option.textContent=
    `${DB_STATE.employee.nome} — ${DB_STATE.employee.matricula||'sem matrícula'}${DB_STATE.employee.ativo===false?' (inativo)':''}`;

   toast(
    action==='reativar'
     ?'Funcionário reativado.'
     :action==='desativar_resetar'
       ?'Funcionário desativado e dados resetados.'
       :'Funcionário desativado com histórico preservado.'
   );
  }catch(error){
   console.error(error);
   toast(errorText(error),'warn');
  }finally{
   submit.disabled=false;
   submit.removeAttribute('aria-busy');
  }
 };

 renderEmployeeActivity();
}

function fillEmployeeForm(f){['nome','cpf','cargo','admissao'].forEach(k=>{const el=document.getElementById(k);if(el)el.value=f?(k==='admissao'?f.data_admissao||'':f[k]||''):''});const matricula=document.getElementById('matricula');if(matricula)matricula.value=f?.matricula||'';const status=document.getElementById('func-status');if(status)status.value=f?.status||'ativo';const access=document.getElementById('acesso-pin-ativo');if(access)access.checked=f?.acesso_ponto_ativo!==false;const force=document.getElementById('exigir-troca-pin');if(force)force.checked=!!f?.exigir_troca_pin;window.__employeePhotoData=null;window.__employeePhotoFileSelected=false}
function employeeStatusLabel(status){return({ativo:'Ativo',ferias:'Férias',afastado:'Afastado',inativo:'Inativo'})[status]||'Ativo'}
function employeeInitials(name=''){return name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase()||'P'}
function employeePhoto(f){return f?.foto_resolvida||(/^https?:|^data:/i.test(f?.foto_url||'')?f.foto_url:null)}
function renderAvatar(photo,name){const el=document.getElementById('func-avatar');if(!el)return;el.innerHTML=photo?`<img src="${photo}" alt="Foto de ${name||'funcionário'}">`:`<span>${employeeInitials(name)}</span>`}
async function renderEmployee(f){
  setTimeout(()=>renderEmployeeActivity(),0);document.getElementById('func-nome').textContent=f?.nome||'Nenhum funcionário cadastrado';const status=f?.status||'ativo',badge=document.getElementById('func-status-badge');if(badge){badge.className=`employee-status ${status}`;badge.innerHTML=`<i></i> ${employeeStatusLabel(status)}`};renderAvatar(employeePhoto(f),f?.nome);document.getElementById('foto-status').textContent=f?.foto_url?'Foto armazenada com segurança no Supabase.':'Nenhuma foto cadastrada.';const pinConfigured=!!(f&&(f.pin_hash||f.pin_configurado));document.getElementById('acesso-status').textContent=f?(pinConfigured?'PIN configurado. Use “Alterar PIN” para substituí-lo.':'PIN ainda não configurado. Clique em “Definir novo PIN”.'):'Salve primeiro os dados cadastrais.';const pinBadge=document.getElementById('pin-status-badge');if(pinBadge){pinBadge.className=`pin-status-badge ${pinConfigured?'configured':'pending'}`;pinBadge.textContent=pinConfigured?'PIN configurado':'Não configurado'}const pinMat=document.getElementById('pin-summary-matricula');if(pinMat)pinMat.textContent=f?.matricula||'—';const pinState=document.getElementById('pin-summary-status');if(pinState)pinState.textContent=pinConfigured?'Configurado':'Não configurado';const pinAccess=document.getElementById('pin-summary-access');if(pinAccess)pinAccess.textContent=f?(f.acesso_ponto_ativo===false?'Bloqueado':'Permitido'):'Aguardando cadastro';const editPin=document.getElementById('editar-pin');if(editPin){editPin.disabled=!f;editPin.textContent=pinConfigured?'Alterar PIN':'Definir novo PIN'};document.getElementById('func-detalhes').innerHTML=f?`<span><strong>Cargo:</strong> ${f.cargo||'—'}</span><span><strong>CPF:</strong> ${f.cpf||'—'}</span><span><strong>Matrícula:</strong> ${f.matricula||'—'}</span><span><strong>Admissão:</strong> ${f.data_admissao?new Intl.DateTimeFormat('pt-BR').format(new Date(f.data_admissao+'T12:00:00')):'—'}</span><span><strong>Carga semanal:</strong> ${fmtMinutes(f.carga_semanal_minutos||2640)}</span><span><strong>Acesso:</strong> ${f.acesso_ponto_ativo===false?'Bloqueado':'Matrícula + PIN'}</span>`:'<span>Preencha o formulário para cadastrar o primeiro funcionário.</span>';const code=f?.codigo_qr||'';document.getElementById('func-qr-code').textContent=code||'Será gerado ao salvar';const qr=document.getElementById('func-qrcode');if(qr){qr.innerHTML='';if(code&&window.QRCode)new QRCode(qr,{text:`${location.origin}${location.pathname.replace(/funcionarios\.html$/,'ponto.html')}?codigo=${encodeURIComponent(code)}`,width:112,height:112,colorDark:'#2a2526',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M})}}
function qrCanvasOrImage(){const box=document.getElementById('func-qrcode');return box?.querySelector('canvas')||box?.querySelector('img')}
function downloadEmployeeQr(){const source=qrCanvasOrImage();if(!source)return toast('Salve o funcionário para gerar o QR.','warn');const a=document.createElement('a');a.download=`qr-${(DB_STATE.employee?.nome||'funcionario').toLowerCase().replace(/[^a-z0-9]+/g,'-')}.png`;a.href=source.tagName==='CANVAS'?source.toDataURL('image/png'):source.src;a.click()}
function printEmployeeQr(){if(!DB_STATE.employee||!qrCanvasOrImage())return toast('Salve o funcionário para gerar o QR.','warn');const src=qrCanvasOrImage().tagName==='CANVAS'?qrCanvasOrImage().toDataURL('image/png'):qrCanvasOrImage().src,w=open('','_blank','width=520,height=650');w.document.write(`<title>QR de ${DB_STATE.employee.nome}</title><style>body{font-family:Arial;text-align:center;padding:40px}img{width:280px;height:280px}h1{font-size:24px}p{font-size:14px}</style><h1>${DB_STATE.employee.nome}</h1><img src="${src}"><p>${DB_STATE.employee.codigo_qr||''}</p>`);w.document.close();w.onload=()=>w.print()}
async function resizeEmployeePhoto(file){if(!file.type.startsWith('image/'))throw new Error('Selecione um arquivo de imagem.');if(file.size>8*1024*1024)throw new Error('A imagem deve ter no máximo 8 MB.');const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error('Não foi possível ler a imagem.'));r.readAsDataURL(file)});const img=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(new Error('Imagem inválida.'));i.src=data});const size=480,canvas=document.createElement('canvas');canvas.width=size;canvas.height=size;const ctx=canvas.getContext('2d'),scale=Math.max(size/img.width,size/img.height),w=img.width*scale,h=img.height*scale;ctx.drawImage(img,(size-w)/2,(size-h)/2,w,h);return canvas.toDataURL('image/jpeg',.82)}

async function initJornada(){
  if(document.getElementById('rc66-panel'))return; // A tela de modelos controla a jornada por vigência.
  const context=await initCommon(['administrador']);if(!context)return;const session=context.session;
  const tbody=document.getElementById('jornada-body');
  try{
    const employees=await window.PlenitudeDB.employees();DB_STATE.employee=employees[0]||null;
    if(!DB_STATE.employee){tbody.innerHTML='<tr><td colspan="6"><div class="mini-empty">Cadastre primeiro um funcionário.</div></td></tr>';document.getElementById('jornada-form').querySelector('button[type="submit"]').disabled=true;return}
    const rows=await window.PlenitudeDB.schedules(DB_STATE.employee.id),schedule=dbScheduleToUi(rows);DB_STATE.schedule=schedule;
    tbody.innerHTML='';schedule.forEach((s,i)=>tbody.insertAdjacentHTML('beforeend',`<tr data-i="${i}"><td><strong>${s.dia}</strong></td><td><input type="time" name="entrada" value="${s.entrada}"></td><td><input type="time" name="almoco" value="${s.almoco}"></td><td><input type="time" name="retorno" value="${s.retorno}"></td><td><input type="time" name="saida" value="${s.saida}"></td><td class="total-dia">${fmtMinutes(totalDay(s))}</td></tr>`));
    tbody.addEventListener('input',updateTotals);updateTotals();
    document.getElementById('jornada-form').onsubmit=async e=>{e.preventDefault();const button=e.currentTarget.querySelector('button[type="submit"]');button.disabled=true;button.textContent='Salvando...';try{const arr=[...tbody.querySelectorAll('tr')].map(tr=>({dia:tr.cells[0].innerText,entrada:tr.querySelector('[name=entrada]').value,almoco:tr.querySelector('[name=almoco]').value,retorno:tr.querySelector('[name=retorno]').value,saida:tr.querySelector('[name=saida]').value}));await window.PlenitudeDB.saveSchedules(DB_STATE.employee.id,arr);DB_STATE.schedule=arr;updateTotals();toast('Jornada salva no Supabase.')}catch(error){toast(errorText(error),'warn');console.error(error)}finally{button.disabled=false;button.textContent='Salvar jornada'}};
  }catch(error){toast(errorText(error),'warn');console.error(error)}
}
function updateTotals(){let weekly=0;document.querySelectorAll('#jornada-body tr').forEach(tr=>{if(!tr.querySelector('[name=entrada]'))return;const g=n=>tr.querySelector(`[name=${n}]`).value,s={entrada:g('entrada'),almoco:g('almoco'),retorno:g('retorno'),saida:g('saida')},t=totalDay(s);weekly+=t;tr.querySelector('.total-dia').textContent=fmtMinutes(t)});const total=document.getElementById('total-semanal');if(total)total.textContent=fmtMinutes(weekly)}


async function refreshAdminPointMovements(){
  if(DB_STATE.profile?.papel!=='administrador'||!DB_STATE.employee)return;
  const today=localDateKey(window.PlenitudeClock?.now?.()||new Date());
  const state=document.getElementById('movement-state');
  const trigger=document.getElementById('temporary-exit');
  const form=document.getElementById('movement-exit-form');
  const reason=document.getElementById('movement-reason');
  const returnButton=document.getElementById('temporary-return');
  const box=document.getElementById('my-movements');

  try{
    const rows=await window.PlenitudeDB.adminMovements(today,today,DB_STATE.employee.id,false);
    const own=(rows||[]).filter(r=>r.funcionario_id===DB_STATE.employee.id);
    const open=own.find(r=>r.status==='aberta')||null;

    if(state){
      state.textContent=open?'Fora da loja':'Dentro da loja';
      state.className=`badge ${open?'warn':''}`;
    }
    if(open){
      if(form){form.hidden=true;form.style.display='none';}
      if(reason){reason.disabled=true;reason.value='';}
      if(trigger){trigger.hidden=true;trigger.style.display='none';trigger.setAttribute('aria-expanded','false');}
      if(returnButton){returnButton.hidden=false;returnButton.style.display='';}
    }else{
      if(returnButton){returnButton.hidden=true;returnButton.style.display='none';}
      if(trigger){trigger.hidden=false;trigger.style.display='';}
    }

    if(box){
      box.innerHTML=own.length
        ?own.map(r=>`<div class="movement-item"><div><strong>${r.status==='aberta'?'Saída temporária em andamento':'Saída temporária'}</strong><small>${formatDbTime(r.inicio_em)}${r.fim_em?` → ${formatDbTime(r.fim_em)}`:' → aguardando retorno'}${r.motivo_informado?` · ${escapeHtml(r.motivo_informado)}`:''}</small></div><span class="request-status ${r.status==='aberta'?'pendente':r.aprovado?'aprovada':'pendente'}">${r.status==='aberta'?'fora da loja':r.aprovado?(escapeHtml(r.classificacao||'analisada')):'aguardando análise'}</span></div>`).join('')
        :'<div class="mini-empty">Nenhuma saída temporária hoje.</div>';
    }
  }catch(error){
    console.error('Falha ao carregar movimentações no modo administrativo.',error);
    if(box)box.innerHTML='<div class="mini-empty">Não foi possível carregar as movimentações.</div>';
  }
}

function setAdminTemporaryExitEditing(open){
  const trigger=document.getElementById('temporary-exit');
  const form=document.getElementById('movement-exit-form');
  const reason=document.getElementById('movement-reason');
  if(!trigger||!form||!reason)return;
  const isOpen=Boolean(open);
  form.hidden=!isOpen;
  form.style.display=isOpen?'grid':'none';
  reason.disabled=!isOpen;
  trigger.hidden=isOpen;
  trigger.style.display=isOpen?'none':'';
  trigger.setAttribute('aria-expanded',String(isOpen));
  if(isOpen)requestAnimationFrame(()=>reason.focus());
  else reason.value='';
}

async function refreshAdminPointAdjustments(){
  if(DB_STATE.profile?.papel!=='administrador'||!DB_STATE.employee)return;
  const box=document.getElementById('my-adjustments');
  if(!box)return;
  try{
    const rows=(await window.PlenitudeDB.adminAdjustmentRequests(null))
      .filter(r=>r.funcionario_id===DB_STATE.employee.id)
      .sort((a,b)=>new Date(b.criado_em||0)-new Date(a.criado_em||0))
      .slice(0,5);
    box.innerHTML=rows.length
      ?rows.map(r=>`<div class="adjustment-item"><div><strong>${new Date(r.data_marcacao+'T12:00:00').toLocaleDateString('pt-BR')} · ${labelForMarkType(r.tipo_marcacao)}</strong><small>${String(r.horario_solicitado||'').slice(0,5)} — ${escapeHtml(r.justificativa||'')}</small></div><span class="request-status ${escapeHtml(String(r.status||''))}">${escapeHtml(String(r.status||''))}</span></div>`).join('')
      :'<div class="mini-empty">Nenhuma solicitação de ajuste.</div>';
  }catch(error){
    console.error('Falha ao carregar ajustes no modo administrativo.',error);
    box.innerHTML='<div class="mini-empty">Não foi possível carregar as solicitações.</div>';
  }
}

async function refreshAdminAdjustmentCurrentMark(){
  if(DB_STATE.profile?.papel!=='administrador'||!DB_STATE.employee)return;
  const mode=document.getElementById('ajuste-modalidade');
  const current=document.getElementById('ajuste-current');
  const note=document.getElementById('ajuste-mode-note');
  const date=document.getElementById('ajuste-data')?.value||'';
  const type=document.getElementById('ajuste-tipo')?.value||'';
  if(!mode||!current||!note)return;

  current.hidden=true;
  current.textContent='';
  current.className='adjustment-current wide';

  if(mode.value!=='correcao'){
    note.textContent='O gestor poderá incluir a marcação ausente após analisar a justificativa.';
    return;
  }

  note.textContent='Correção de horário: o sistema confere a marcação já gravada antes de permitir o envio.';
  if(!date||!type)return;

  current.hidden=false;
  current.textContent='Consultando horário atualmente registrado...';
  try{
    const rows=(await window.PlenitudeDB.marksForRange(date,date))
      .filter(m=>m.funcionario_id===DB_STATE.employee.id);
    const mark=rows.find(m=>String(m.tipo)===String(type));
    if(!mark){
      current.className='adjustment-current wide warn';
      current.textContent='Essa marcação não existe nessa data. Use a opção de marcação não registrada.';
      return;
    }
    current.className='adjustment-current wide ok';
    current.innerHTML=`<b>Horário atualmente registrado:</b> ${formatDbTime(mark.registrado_em)}. Informe abaixo o horário correto.`;
  }catch(error){
    current.className='adjustment-current wide warn';
    current.textContent='Não foi possível consultar o horário atualmente registrado.';
    console.error(error);
  }
}

function setAdminAdjustmentEditing(open){
  const toggle=document.getElementById('toggle-adjustment');
  const form=document.getElementById('adjustment-form');
  const help=document.getElementById('adjustment-help');
  const current=document.getElementById('ajuste-current');
  if(!toggle||!form||!help)return;
  const isOpen=Boolean(open);
  form.hidden=!isOpen;
  form.style.display=isOpen?'grid':'none';
  form.classList.toggle('is-open',isOpen);
  toggle.textContent=isOpen?'Fechar solicitação':'Abrir nova solicitação';
  toggle.setAttribute('aria-expanded',String(isOpen));
  help.hidden=isOpen;
  if(isOpen){
    form.reset();
    document.getElementById('ajuste-modalidade').value='inclusao';
    document.getElementById('ajuste-data').value=localDateKey(window.PlenitudeClock?.now?.()||new Date());
    refreshAdminAdjustmentCurrentMark();
    requestAnimationFrame(()=>document.getElementById('ajuste-data')?.focus());
  }else{
    form.reset();
    if(current){current.hidden=true;current.textContent='';}
  }
}

function openAdminAdjustmentFromQuery(){
  if(DB_STATE.profile?.papel!=='administrador'||!DB_STATE.employee)return;
  const params=new URLSearchParams(location.search);
  if(params.get('ajuste')!=='1')return;

  const mode=params.get('modalidade')||'inclusao';
  const date=params.get('data')||'';
  const type=params.get('tipo')||'';

  setAdminAdjustmentEditing(true);
  const modeEl=document.getElementById('ajuste-modalidade');
  const dateEl=document.getElementById('ajuste-data');
  const typeEl=document.getElementById('ajuste-tipo');
  if(modeEl&&['inclusao','correcao'].includes(mode))modeEl.value=mode;
  if(dateEl&&/^\d{4}-\d{2}-\d{2}$/.test(date))dateEl.value=date;
  if(typeEl&&['entrada','inicio_intervalo','fim_intervalo','saida'].includes(type))typeEl.value=type;
  refreshAdminAdjustmentCurrentMark();
  document.getElementById('adjustment-form')?.scrollIntoView({behavior:'smooth',block:'center'});
  requestAnimationFrame(()=>document.getElementById('ajuste-horario')?.focus());

  params.delete('ajuste');params.delete('modalidade');params.delete('data');params.delete('tipo');
  const clean=`${location.pathname}${params.toString()?`?${params.toString()}`:''}${location.hash||''}`;
  history.replaceState({},'',clean);
}

function initAdminPointSelfService(){
  if(DB_STATE.profile?.papel!=='administrador')return;

  const exit=document.getElementById('temporary-exit');
  const cancel=document.getElementById('temporary-exit-cancel');
  const send=document.getElementById('temporary-exit-send');
  const ret=document.getElementById('temporary-return');
  const toggle=document.getElementById('toggle-adjustment');
  const form=document.getElementById('adjustment-form');
  const mode=document.getElementById('ajuste-modalidade');
  const date=document.getElementById('ajuste-data');
  const type=document.getElementById('ajuste-tipo');

  if(exit&&!exit.dataset.adminBound){
    exit.dataset.adminBound='1';
    exit.addEventListener('click',e=>{e.preventDefault();setAdminTemporaryExitEditing(true);});
  }
  if(cancel&&!cancel.dataset.adminBound){
    cancel.dataset.adminBound='1';
    cancel.addEventListener('click',e=>{e.preventDefault();setAdminTemporaryExitEditing(false);});
  }
  if(send&&!send.dataset.adminBound){
    send.dataset.adminBound='1';
    send.addEventListener('click',async e=>{
      e.preventDefault();
      if(!DB_STATE.employee)return;
      const reason=document.getElementById('movement-reason').value.trim();
      if(reason.length<3)return toast('Informe resumidamente o motivo da saída.','warn');
      const previous=send.textContent;
      send.disabled=true;send.textContent='Enviando...';
      try{
        const movement=await window.PlenitudeDB.registerAdminMovementNow(DB_STATE.employee.id,'saida',reason);
        toast(`Saída temporária registrada às ${formatDbTime(movement.inicio_em)}.`);
        setAdminTemporaryExitEditing(false);
        await refreshAdminPointMovements();
      }catch(error){toast(errorText(error),'warn');console.error(error);}
      finally{send.disabled=false;send.textContent=previous;}
    });
  }
  if(ret&&!ret.dataset.adminBound){
    ret.dataset.adminBound='1';
    ret.addEventListener('click',async e=>{
      e.preventDefault();
      if(!DB_STATE.employee)return;
      const previous=ret.textContent;
      ret.disabled=true;ret.textContent='Registrando retorno...';
      try{
        const movement=await window.PlenitudeDB.registerAdminMovementNow(DB_STATE.employee.id,'retorno','');
        toast(`Retorno registrado às ${formatDbTime(movement.fim_em)}.`);
        await refreshAdminPointMovements();
      }catch(error){toast(errorText(error),'warn');console.error(error);}
      finally{ret.disabled=false;ret.textContent=previous;}
    });
  }

  if(toggle&&!toggle.dataset.adminBound){
    toggle.dataset.adminBound='1';
    toggle.addEventListener('click',e=>{
      e.preventDefault();
      setAdminAdjustmentEditing(toggle.getAttribute('aria-expanded')!=='true');
    });
  }
  [mode,date,type].forEach(el=>{
    if(el&&!el.dataset.adminBound){
      el.dataset.adminBound='1';
      el.addEventListener('change',refreshAdminAdjustmentCurrentMark);
    }
  });
  if(form&&!form.dataset.adminBound){
    form.dataset.adminBound='1';
    form.addEventListener('submit',async e=>{
      e.preventDefault();
      if(!DB_STATE.employee)return;
      const submit=e.submitter||form.querySelector('button[type="submit"]');
      if(submit?.disabled)return;
      if(submit){submit.disabled=true;submit.textContent='Enviando...';}
      try{
        await window.PlenitudeDB.createAdminAdjustmentRequest(
          DB_STATE.employee.id,
          document.getElementById('ajuste-modalidade').value,
          document.getElementById('ajuste-data').value,
          document.getElementById('ajuste-tipo').value,
          document.getElementById('ajuste-horario').value,
          document.getElementById('ajuste-justificativa').value
        );
        toast('Solicitação enviada para análise.');
        setAdminAdjustmentEditing(false);
        await refreshAdminPointAdjustments();
      }catch(error){toast(errorText(error),'warn');console.error(error);}
      finally{if(submit){submit.disabled=false;submit.textContent='Enviar solicitação';}}
    });
  }

  setAdminTemporaryExitEditing(false);
  setAdminAdjustmentEditing(false);
  refreshAdminPointMovements();
  refreshAdminPointAdjustments();
  console.info('[Plenitude Ponto RC6.5.6] autoatendimento administrativo do ponto inicializado');
}

async function initPonto(){
  const context=await initCommon(['administrador','funcionario']);if(!context)return;const session=context.session;
  await window.PlenitudeClock?.sync?.();

  const clock=()=>{
    const d=window.PlenitudeClock?.now?.()||new Date();
    document.getElementById('clock-date').textContent=
      window.PlenitudeClock?.formatDate?.(d,{dateStyle:'full'})||
      new Intl.DateTimeFormat('pt-BR',{dateStyle:'full'}).format(d);
    document.getElementById('clock-time').textContent=
      window.PlenitudeClock?.formatTime?.(d)||
      d.toLocaleTimeString('pt-BR');
    renderOfficialClockStatus();
  };

  clock();
  setInterval(clock,1000);
  try{
    const profile=await window.PlenitudeDB.profile();
    const employees=profile.papel==='administrador'?await window.PlenitudeDB.employees():[];
    DB_STATE.profile=profile;DB_STATE.employees=employees;
    const selector=document.getElementById('ponto-funcionario-select');
    if(profile.papel==='administrador'){
      selector.hidden=false;
      selector.innerHTML=employees.length
        ?employees.map(f=>`<option value="${escapeHtml(f.id)}">${escapeHtml(f.nome)}${f.ativo===false?' (inativo)':''}</option>`).join('')
        :'<option value="">Nenhum funcionário cadastrado</option>';

      const requestedEmployeeId=
        new URLSearchParams(location.search).get('funcionario')||
        localStorage.getItem('plenitude-dashboard-employee');

      DB_STATE.employee=
        employees.find(f=>f.id===requestedEmployeeId)||
        employees[0]||
        null;

      if(DB_STATE.employee){
        selector.value=DB_STATE.employee.id;
        localStorage.setItem(
          'plenitude-dashboard-employee',
          DB_STATE.employee.id
        );
      }

      selector.onchange=async()=>{
        DB_STATE.employee=
          employees.find(f=>f.id===selector.value)||
          null;

        if(DB_STATE.employee){
          localStorage.setItem(
            'plenitude-dashboard-employee',
            DB_STATE.employee.id
          );

          const url=new URL(location.href);
          url.searchParams.set('funcionario',DB_STATE.employee.id);
          history.replaceState({},'',url);
        }

        renderClockEmployee(DB_STATE.employee);
        await loadRealPunches();
        await refreshAdminPointMovements();
        await refreshAdminPointAdjustments();
      };
    }else{
      DB_STATE.employee=await window.PlenitudeDB.ownEmployee();
      selector.hidden=true;
      document.body.classList.add('employee-mode');
      const back=document.querySelector('.back-link');if(back)back.remove();
    }
    if(!DB_STATE.employee){document.getElementById('clock-employee').textContent=profile.papel==='funcionario'?'Conta ainda não vinculada a um funcionário':'Nenhum funcionário cadastrado';document.getElementById('clock-status').textContent='Acesso pendente';document.getElementById('registrar').disabled=true;renderRealPunches([]);return}
    renderClockEmployee(DB_STATE.employee);
    await loadRealPunches();
    if(profile.papel==='administrador'){
      initAdminPointSelfService();
      openAdminAdjustmentFromQuery();
    }
    let adminPointRegistrationInFlight=false;
    document.getElementById('registrar').onclick=async()=>{
      if(adminPointRegistrationInFlight)return;
      adminPointRegistrationInFlight=true;
      const button=document.getElementById('registrar');
      button.disabled=true;
      button.classList.add('loading');
      button.setAttribute('aria-busy','true');
      try{
        const mark=await window.PlenitudeDB.registerPoint(DB_STATE.employee.id);
        await loadRealPunches();
        const label=labelForMarkType(mark?.tipo);
        const time=formatDbTime(mark?.registrado_em);
        toast(`${label} registrada às ${time}.`);
      }catch(error){
        toast(errorText(error),'warn');
        console.error(error);
      }finally{
        adminPointRegistrationInFlight=false;
        button.classList.remove('loading');
        button.removeAttribute('aria-busy');
        await loadRealPunches();
      }
    };
    window.PlenitudeDB.subscribeMarks(async()=>{if(document.visibilityState==='visible')await loadRealPunches()});
  }catch(error){toast(errorText(error),'warn');console.error(error)}
}
function renderOfficialClockStatus(){
  const target=document.getElementById('clock-source-status');
  if(!target||!window.PlenitudeClock)return;

  const info=window.PlenitudeClock.info();
  const warning=window.PlenitudeClock.differenceWarning();

  if(info.source==='server'){
    target.className='clock-source-status server';
    target.innerHTML=warning
      ?`<strong>● Horário oficial do servidor</strong><small>${warning.message}</small>`
      :'<strong>● Horário oficial do servidor</strong>';
  }else if(info.source==='local'){
    target.className='clock-source-status local';
    target.innerHTML='<strong>● Contingência — horário local do dispositivo</strong>';
  }else{
    target.className='clock-source-status unavailable';
    target.innerHTML='<strong>⚠ Horário oficial indisponível</strong><small>Não registre o ponto até a sincronização.</small>';
  }
}

function renderClockEmployee(f){if(!f)return;document.getElementById('clock-employee').textContent=f.nome;const status=document.getElementById('clock-status');if(status){status.textContent=employeeStatusLabel(f.status||'ativo');status.className=`${f.status||'ativo'}`};const avatar=document.getElementById('clock-avatar'),photo=employeePhoto(f);if(avatar)avatar.innerHTML=photo?`<img src="${photo}" alt="Foto de ${f.nome}">`:`<span>${employeeInitials(f.nome)}</span>`}
function labelForMarkType(type){return({entrada:'Entrada',inicio_intervalo:'Início do almoço',fim_intervalo:'Retorno do almoço',saida:'Saída'})[type]||'Marcação'}
function formatDbTime(value){return value?new Date(value).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'—'}
let lunchSchedule={key:'',rows:null};
let lunchMarkerRequest=0;
/* Informativo: uma falha aqui nunca interfere no registro do ponto. */
async function refreshLunchMarker(employeeId,day,marks){
  const marker=window.PlenitudeLunchMarker;if(!marker)return;
  const request=++lunchMarkerRequest,key=`${employeeId}|${day}`;
  try{
    if(lunchSchedule.key!==key){
      marker.clear();
      const rows=await window.PlenitudeDB.schedules(employeeId,day);
      if(request!==lunchMarkerRequest)return;
      lunchSchedule={key,rows};
    }
    marker.show({rows:lunchSchedule.rows,day,marks});
  }catch(error){
    if(request===lunchMarkerRequest)marker.clear();
    console.warn('Marcador de almoço indisponível.',error);
  }
}
async function loadRealPunches(){
  if(!DB_STATE.employee){lunchMarkerRequest++;window.PlenitudeLunchMarker?.clear();return renderRealPunches([])}
  renderClockEmployee(DB_STATE.employee);
  const today=localDateKey(window.PlenitudeClock?.now?.()||new Date()),marks=(await window.PlenitudeDB.marksForRange(today,today)).filter(m=>m.funcionario_id===DB_STATE.employee.id);
  renderRealPunches(marks);
  refreshLunchMarker(DB_STATE.employee.id,today,marks);
  if(DB_STATE.profile?.papel==='funcionario') await renderEmployeeSummary(marks);
}
function renderRealPunches(marks){
  const list=document.getElementById('lista-pontos'),button=document.getElementById('registrar');
  list.innerHTML=marks.length?marks.map(m=>`<div class="punch-item"><span>${labelForMarkType(m.tipo)}</span><strong>${formatDbTime(m.registrado_em)}</strong></div>`).join(''):'<div class="mini-empty">Nenhuma marcação feita hoje.</div>';
  document.getElementById('proxima').textContent=marks.length<4?`Próxima marcação: ${punchLabels[marks.length]}`:'Jornada de hoje concluída';
  if(button)button.disabled=!DB_STATE.employee||marks.length>=4;
  const percent=Math.min(100,marks.length*25);
  const progressLabel=document.getElementById('journey-progress-label');
  const progressStage=document.getElementById('journey-progress-stage');
  const progressFill=document.getElementById('journey-progress-fill');
  if(progressLabel)progressLabel.textContent=percent+'% da jornada';
  if(progressStage)progressStage.textContent=marks.length===0?'Aguardando entrada':marks.length<4?'Próxima etapa: '+punchLabels[marks.length]:'Jornada concluída';
  if(progressFill)progressFill.style.width=percent+'%';
  const progress=document.getElementById('punch-progress');if(progress)progress.innerHTML=punchLabels.map((_,i)=>`<span class="progress-step ${i<marks.length?'done':''}"></span>`).join('');
  const steps=document.getElementById('punch-steps');if(steps)steps.innerHTML=punchLabels.map((name,i)=>`<div class="punch-step ${i<marks.length?'done':''} ${i===marks.length?'current':''}"><span class="step-icon">${i<marks.length?'✓':i+1}</span><strong>${name}</strong><small>${marks[i]?formatDbTime(marks[i].registrado_em):'Aguardando'}</small></div>`).join('');
}


async function renderEmployeeSummary(todayMarks){
  const panel=document.getElementById('employee-self-service');if(!panel||!DB_STATE.employee)return;
  try{
    const now=new Date(),firstMonth=new Date(now.getFullYear(),now.getMonth(),1);
    const monday=new Date(now);monday.setDate(now.getDate()-now.getDay());
    const employeeId=DB_STATE.employee.id;
    const weekKey=date=>{const d=new Date(date);d.setDate(d.getDate()-d.getDay());return localDateKey(d);};
    const start=firstMonth<monday?firstMonth:monday;
    const weeks=new Set();
    for(const d=new Date(start);d<=now;d.setDate(d.getDate()+1))weeks.add(weekKey(d));
    const [weeklySchedules,weekMarks,monthMarks]=await Promise.all([
      Promise.all([...weeks].map(async key=>[key,dbScheduleToUi(await window.PlenitudeDB.schedules(employeeId,key))])),
      window.PlenitudeDB.marksForRange(localDateKey(monday),localDateKey(now)),
      window.PlenitudeDB.marksForRange(localDateKey(firstMonth),localDateKey(now))
    ]);
    const schedulesByWeek=new Map(weeklySchedules);
    const plannedFor=date=>scheduleForDateFrom(schedulesByWeek.get(weekKey(date)),date);
    const balanceFor=(marks)=>{
      const grouped={};marks.filter(m=>m.funcionario_id===DB_STATE.employee.id).forEach(m=>(grouped[m.data_local]??=[]).push(m));
      let total=0;
      Object.entries(grouped).forEach(([key,list])=>{
        const times=list.sort((a,b)=>new Date(a.registrado_em)-new Date(b.registrado_em)).map(m=>formatDbTime(m.registrado_em));
        const c=calcPunchDay(times,plannedFor(dateFromKey(key)));if(c)total+=c.diff;
      });return total;
    };
    const todayTimes=todayMarks.map(m=>formatDbTime(m.registrado_em));
    const todayCalc=calcPunchDay(todayTimes,plannedFor(now));
    document.getElementById('self-today-balance').textContent=todayCalc?signedMinutes(todayCalc.diff):'Em andamento';
    document.getElementById('self-week-balance').textContent=signedMinutes(balanceFor(weekMarks));
    document.getElementById('self-month-balance').textContent=signedMinutes(balanceFor(monthMarks));
    document.getElementById('self-profile-name').textContent=DB_STATE.employee.nome||'—';
    document.getElementById('self-profile-role').textContent=DB_STATE.employee.cargo||'Funcionário';
    document.getElementById('self-profile-code').textContent=DB_STATE.employee.matricula||DB_STATE.employee.codigo_qr||'—';
    panel.hidden=false;
  }catch(error){console.error(error)}
}

async function initRelatorios(){
  const context=await initCommon(['administrador']);if(!context)return;
  const month=document.getElementById('rel-mes'),now=new Date();
  const params=new URLSearchParams(location.search);
  month.value=params.get('mes')||
   `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;

  try{
    const [employees,profile]=await Promise.all([
      window.PlenitudeDB.employees(),
      window.PlenitudeDB.profile()
    ]);

    DB_STATE.employees=employees;
    DB_STATE.profile=profile;

    const select=document.getElementById('rel-funcionario');
    select.innerHTML=employees.length
     ?employees.map(f=>`<option value="${escapeHtml(f.id)}">${escapeHtml(f.nome)} — ${escapeHtml(f.matricula||'sem matrícula')}${f.ativo===false?' (inativo)':''}</option>`).join('')
     :'<option value="">Nenhum funcionário cadastrado</option>';

    const requestedEmployee=params.get('funcionario');
    if(requestedEmployee&&employees.some(item=>item.id===requestedEmployee)){
     select.value=requestedEmployee;
    }

    document.getElementById('atualizar-relatorio').onclick=renderRelatorio;
    document.getElementById('imprimir-relatorio').onclick=()=>window.print();
    document.getElementById('imprimir-todos-relatorio').onclick=()=>{
     const selectedMonth=month.value;
     if(!selectedMonth)return;

     window.open(
      `espelhos-impressao.html?mes=${encodeURIComponent(selectedMonth)}&todos=1`,
      '_blank',
      'noopener'
     );
    };

    select.onchange=renderRelatorio;
    month.onchange=renderRelatorio;
    await renderRelatorio();
  }catch(error){toast(errorText(error),'warn');console.error(error)}
}
function balanceStatusLabel(status){return({completo:'Completo',falta:'Falta',pendente:'Pendente',aguardando:'Aguardando',futuro:'Futuro',sem_jornada:'Sem jornada',extra:'Hora extra',folga:'Folga',ferias:'Férias',feriado:'Feriado',feriado_trabalhado:'Feriado trabalhado',feriado_banco_dobro:'Feriado — banco em dobro',feriado_folha:'Feriado — folha',atestado:'Atestado',abonado:'Abonado'})[status]||status||'—'}
function balanceStatusClass(status){return ['falta','pendente'].includes(status)?'negative':['completo','extra','feriado','feriado_trabalhado','feriado_banco_dobro','feriado_folha','abonado'].includes(status)?'positive':''}
async function renderRelatorio(){
  try{
    const selected=document.getElementById('rel-mes').value,employeeId=document.getElementById('rel-funcionario').value;
    if(!selected||!employeeId){document.getElementById('relatorio-body').innerHTML='';document.getElementById('relatorio-vazio').style.display='block';return}
    const [year,month]=selected.split('-').map(Number),last=new Date(year,month,0).getDate(),start=`${selected}-01`,end=`${selected}-${String(last).padStart(2,'0')}`;
    const employee=DB_STATE.employees.find(f=>f.id===employeeId)||{};
    const company=DB_STATE.profile?.empresas||{};
    document.getElementById('espelho-empresa').textContent=company.nome_fantasia||company.razao_social||'Livraria Plenitude';
    document.getElementById('espelho-endereco').textContent=[company.endereco,company.cidade,company.uf].filter(Boolean).join(' — ')||'—';
    document.getElementById('espelho-periodo').textContent=new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric'}).format(new Date(year,month-1,1));
    document.getElementById('espelho-emissao').textContent=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short'}).format(new Date());
    document.getElementById('espelho-funcionario').textContent=employee.nome||'—';
    document.getElementById('espelho-matricula').textContent=employee.matricula||'—';
    document.getElementById('espelho-cargo').textContent=employee.cargo||'—';
    document.getElementById('espelho-admissao').textContent=employee.data_admissao?new Intl.DateTimeFormat('pt-BR').format(dateFromKey(employee.data_admissao)):'—';
    document.title=`Espelho de Ponto - ${employee.nome||'Funcionário'} - ${selected}`;
    const [result,accumulated]=await Promise.all([
      window.PlenitudeDB.bankHours(employeeId,start,end),
      window.PlenitudeDB.accumulatedBankHours(employeeId,year,month)
    ]);
    const summary=result.resumo||{},days=result.dias||[];
    document.getElementById('rel-dias').textContent=summary.dias_trabalhados||0;
    const plannedMinutes=days.reduce(
      (total,day)=>total+Number(day.previsto_minutos||0),
      0
    );
    document.getElementById('rel-previsto').textContent=fmtMinutes(plannedMinutes);
    document.getElementById('rel-horas').textContent=fmtMinutes(summary.trabalhado_minutos||0);
    document.getElementById('rel-saldo').textContent=signedMinutes(summary.saldo_minutos||0);
    const accumulatedElement=document.getElementById('rel-banco-acumulado');
    if(accumulatedElement){
      accumulatedElement.textContent=signedMinutes(
        Number(accumulated?.saldo_acumulado_minutos||0)
      );
      accumulatedElement.title=
        `Saldo anterior: ${signedMinutes(Number(accumulated?.saldo_anterior_minutos||0))} | `+
        `Competência: ${signedMinutes(Number(accumulated?.saldo_competencia_minutos||0))}`;
    }
    document.getElementById('rel-creditos').textContent=`+${fmtMinutes(summary.credito_minutos||0)}`;
    document.getElementById('rel-debitos').textContent=`−${fmtMinutes(summary.debito_minutos||0)}`;
    document.getElementById('rel-pendencias').textContent=String((summary.pendencias||0)+(summary.faltas||0));
    const relevant=days.filter(d=>d.previsto_minutos>0||d.quantidade_marcacoes>0||d.ocorrencia||d.feriado);
    const body=document.getElementById('relatorio-body'),empty=document.getElementById('relatorio-vazio');
    body.innerHTML=relevant.map(r=>{
      const marks=(r.marcacoes||[]).map(v=>formatDbTime(v));
      const saldo=r.saldo_minutos===null||r.saldo_minutos===undefined?'—':signedMinutes(r.saldo_minutos);
      const holidayName=r.feriado?.nome?` <small title="Feriado cadastrado no calendário da empresa">${escapeHtml(r.feriado.nome)}</small>`:'';
      return `<tr><td>${new Intl.DateTimeFormat('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit'}).format(dateFromKey(r.data))}</td>${[0,1,2,3].map(i=>`<td>${marks[i]||'—'}</td>`).join('')}<td>${fmtMinutes(r.previsto_minutos||0)}</td><td>${fmtMinutes(r.trabalhado_minutos||0)}</td><td class="${r.saldo_minutos<0?'negative':r.saldo_minutos>0?'positive':''}">${saldo}</td><td><span class="report-status ${balanceStatusClass(r.status)}">${balanceStatusLabel(r.status)}</span>${holidayName}${r.tolerancia_aplicada?' <small title="Horário real preservado; tolerância aplicada apenas ao cálculo">Tolerância</small>':''}${r.alerta_intervalo?' <small class="negative">'+(r.alerta_intervalo==='intervalo_curto'?'Intervalo curto':'Intervalo excedido')+'</small>':''}</td></tr>`;
    }).join('');
    empty.style.display=relevant.length?'none':'block';
  }catch(error){toast(errorText(error),'warn');console.error(error)}
}


function updateExtrasAutomaticasSwitch(){
  const input=document.getElementById('extras-auto');
  if(!input)return;

  const control=input.closest('.switch-control');
  const row=input.closest('.settings-switch-row');
  const state=control?.querySelector('.switch-state');
  const description=document.getElementById('extras-auto-description');
  const enabled=Boolean(input.checked);

  if(state){
    state.textContent=enabled?'Ativado':'Desativado';
    state.setAttribute('aria-label',enabled?'Ativado':'Desativado');
  }

  if(description){
    description.textContent=enabled
      ?'Quando ativado, todo tempo trabalhado além da jornada prevista é creditado automaticamente no banco de horas.'
      :'Quando desativado, créditos positivos somente entram no banco após autorização do gestor.';
  }

  row?.classList.toggle('is-enabled',enabled);
  row?.classList.toggle('is-disabled',!enabled);
  input.setAttribute('aria-checked',String(enabled));
}

async function initConfiguracoes(){
  const context=await initCommon(['administrador']);if(!context)return;const session=context.session;
  try{
    const profile=await window.PlenitudeDB.profile();
    const company=profile.empresas||{};
    document.getElementById('empresa-nome').value=company.nome_fantasia||company.razao_social||'Livraria Plenitude';
    document.getElementById('empresa-endereco').value=company.endereco||'';
    document.getElementById('admin-nome').value=profile.nome||'Administrador';
    document.getElementById('admin-email').value=profile.email||session.user.email||'';
    document.getElementById('admin-email').readOnly=true;
    document.getElementById('tol-entrada').value=company.tolerancia_entrada_minutos??15;document.getElementById('tol-saida').value=company.tolerancia_saida_minutos??10;document.getElementById('int-min').value=Math.max(30,company.intervalo_minimo_minutos??30);document.getElementById('int-max').value=company.intervalo_maximo_minutos??120;document.getElementById('extras-auto').checked=company.horas_extras_automaticas!==false;
    updateExtrasAutomaticasSwitch();
    document.getElementById('extras-auto').addEventListener('change',updateExtrasAutomaticasSwitch);document.getElementById('limite-banco').value=Math.round((company.limite_banco_horas_minutos??2400)/60);
    document.getElementById('config-form').onsubmit=async e=>{
      e.preventDefault();
      const button=e.submitter; if(button)button.disabled=true;
      try{
        await window.PlenitudeDB.updateSettings({
          empresaNome:document.getElementById('empresa-nome').value,
          endereco:document.getElementById('empresa-endereco').value,
          adminNome:document.getElementById('admin-nome').value
        });
        toast('Configurações salvas no Supabase.');
      }catch(error){toast(errorText(error),'warn');console.error(error)}finally{if(button)button.disabled=false}
    };
    document.getElementById('politicas-form').onsubmit=async e=>{e.preventDefault();const b=e.submitter;if(b)b.disabled=true;try{await window.PlenitudeDB.savePointPolicies({entrada:Number(document.getElementById('tol-entrada').value),saida:Number(document.getElementById('tol-saida').value),intervaloMinimo:Number(document.getElementById('int-min').value),intervaloMaximo:Number(document.getElementById('int-max').value),extrasAutomaticas:document.getElementById('extras-auto').checked,limiteBanco:Number(document.getElementById('limite-banco').value)*60});updateExtrasAutomaticasSwitch();toast('Políticas de ponto salvas.');}catch(error){toast(errorText(error),'warn')}finally{if(b)b.disabled=false}};
    const masterForm=document.getElementById('master-pin-form');
    const masterBadge=document.getElementById('master-pin-badge');
    const masterCurrentWrap=document.getElementById('master-current-wrap');

    if(masterForm&&masterBadge){
      const masterStatus=await window.PlenitudeDB.masterPinStatus();
      const masterConfigured=Boolean(masterStatus?.configurado);

      masterBadge.textContent=masterConfigured?'Configurado':'Não configurado';
      masterBadge.classList.toggle('success',masterConfigured);
      if(masterCurrentWrap)masterCurrentWrap.hidden=!masterConfigured;

      masterForm.onsubmit=async e=>{
        e.preventDefault();
        const b=e.submitter;
        if(b)b.disabled=true;

        const current=document.getElementById('master-pin-current')?.value.trim()||'';
        const next=document.getElementById('master-pin-new')?.value.trim()||'';
        const confirmPin=document.getElementById('master-pin-confirm')?.value.trim()||'';

        try{
          if(!/^\d{6}$/.test(next))throw new Error('O PIN Mestre deve ter exatamente 6 números.');
          if(next!==confirmPin)throw new Error('A confirmação do PIN Mestre não confere.');
          if(masterConfigured&&!/^\d{6}$/.test(current))throw new Error('Informe o PIN Mestre atual.');

          await window.PlenitudeDB.setMasterPin(next,current);
          toast(masterConfigured?'PIN Mestre alterado.':'PIN Mestre configurado.');
          masterForm.reset();
          masterBadge.textContent='Configurado';
          masterBadge.classList.add('success');
          if(masterCurrentWrap)masterCurrentWrap.hidden=false;
        }catch(error){
          toast(errorText(error),'warn');
        }finally{
          if(b)b.disabled=false;
        }
      };
    }
    const backupButton=document.getElementById('exportar-backup');
    if(backupButton){
      backupButton.onclick=async()=>{
        backupButton.disabled=true;
        try{
          const data=await window.PlenitudeDB.backupData();
          const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
          const a=document.createElement('a');
          a.href=URL.createObjectURL(blob);
          a.download=`plenitude-ponto-backup-${localDateKey()}.json`;
          a.click();
          URL.revokeObjectURL(a.href);
          toast('Backup do Supabase baixado.');
        }catch(error){
          toast(errorText(error),'warn');
          console.error(error);
        }finally{
          backupButton.disabled=false;
        }
      };
    }
  }catch(error){toast(errorText(error),'warn');console.error(error)}
}

let calendarCursor=new Date();
let CALENDAR_STATE={employee:null,events:[],marks:[]};
const occurrenceTypeToDb={'Folga':'folga','Férias':'ferias','Feriado':'feriado','Atestado':'atestado','Compensação':'compensacao'};
const occurrenceTypeFromDb={folga:'Folga',ferias:'Férias',feriado:'Feriado',atestado:'Atestado',compensacao:'Compensação',justificativa:'Justificativa'};
async function initCalendario(){
  const context=await initCommon(['administrador']);
  if(!context)return;

  try{
    const employees=await window.PlenitudeDB.employees();
    CALENDAR_STATE.employee=employees[0]||null;
    CALENDAR_STATE.holidays=[];

    const employeeSelect=document.getElementById('calendar-employee');
    employeeSelect.innerHTML=employees.length
      ?employees.map(employee=>`
        <option value="${employee.id}">
          ${escapeHtml(employee.nome)} — ${escapeHtml(employee.matricula||'sem matrícula')}${employee.ativo===false?' (inativo)':''}
        </option>`).join('')
      :'<option value="">Nenhum funcionário cadastrado</option>';

    employeeSelect.onchange=async()=>{
      CALENDAR_STATE.employee=employees.find(item=>item.id===employeeSelect.value)||null;
      await renderCalendar();
    };

    calendarCursor=new Date();

    document.getElementById('cal-prev').onclick=async()=>{
      calendarCursor.setMonth(calendarCursor.getMonth()-1);
      await renderCalendar();
    };

    document.getElementById('cal-next').onclick=async()=>{
      calendarCursor.setMonth(calendarCursor.getMonth()+1);
      await renderCalendar();
    };

    document.getElementById('event-form').onsubmit=async event=>{
      event.preventDefault();

      if(!CALENDAR_STATE.employee){
        toast('Cadastre ou selecione um funcionário.','warn');
        return;
      }

      const date=document.getElementById('event-date').value;
      const type=document.getElementById('event-type').value;
      const note=document.getElementById('event-note').value.trim();

      if(!date)return;

      const button=event.submitter;
      if(button)button.disabled=true;

      try{
        await window.PlenitudeDB.saveOccurrence(
          CALENDAR_STATE.employee.id,
          {
            tipo:occurrenceTypeToDb[type],
            dataInicio:date,
            dataFim:date,
            descricao:note
          }
        );
        toast('Ocorrência salva.');
        await renderCalendar();
      }catch(error){
        toast(errorText(error),'warn');
        console.error(error);
      }finally{
        if(button)button.disabled=false;
      }
    };

    document.getElementById('holiday-form').onsubmit=saveHolidayFromForm;
    document.getElementById('holiday-new').onclick=resetHolidayForm;
    document.getElementById('holiday-delete').onclick=deleteHolidayFromForm;

    document.getElementById('holiday-seed-year').onclick=async()=>{
      const year=calendarCursor.getFullYear();
      const confirmed=confirm(
        `Carregar o calendário oficial de ${year} para Serra/ES?\n\n`+
        'Feriados já cadastrados não serão duplicados. Pontos facultativos serão carregados desativados para conferência.'
      );

      if(!confirmed)return;

      const button=document.getElementById('holiday-seed-year');
      button.disabled=true;

      try{
        const result=await window.PlenitudeDB.seedCompanyHolidays(year);
        toast(`${result.inseridos||0} data(s) adicionada(s) ao calendário.`);
        await renderCalendar();
      }catch(error){
        toast(errorText(error),'warn');
        console.error(error);
      }finally{
        button.disabled=false;
      }
    };

    await renderCalendar();
  }catch(error){
    toast(errorText(error),'warn');
    console.error(error);
  }
}

function resetHolidayForm(){
  document.getElementById('holiday-form').reset();
  document.getElementById('holiday-id').value='';
  document.getElementById('holiday-active').checked=true;
  document.getElementById('holiday-reduces-load').checked=true;
  document.getElementById('holiday-rule').value='banco_simples';
  document.getElementById('holiday-scope').value='nacional';
  document.getElementById('holiday-editor-status').textContent='Novo';
  document.getElementById('holiday-delete').hidden=true;
}

function fillHolidayForm(holiday){
  document.getElementById('holiday-id').value=holiday.id||'';
  document.getElementById('holiday-date').value=holiday.data;
  document.getElementById('holiday-name').value=holiday.nome||'';
  document.getElementById('holiday-scope').value=holiday.abrangencia||'empresa';
  document.getElementById('holiday-rule').value=holiday.regra_trabalho||'banco_simples';
  document.getElementById('holiday-reduces-load').checked=holiday.reduz_carga!==false;
  document.getElementById('holiday-active').checked=holiday.ativo!==false;
  document.getElementById('holiday-note').value=holiday.observacao||'';
  document.getElementById('holiday-editor-status').textContent='Editando';
  document.getElementById('holiday-delete').hidden=false;
  document.getElementById('holiday-editor-status').scrollIntoView({
    behavior:'smooth',
    block:'center'
  });
}

async function saveHolidayFromForm(event){
  event.preventDefault();
  const button=event.submitter;
  if(button)button.disabled=true;

  try{
    await window.PlenitudeDB.saveCompanyHoliday({
      id:document.getElementById('holiday-id').value||null,
      data:document.getElementById('holiday-date').value,
      nome:document.getElementById('holiday-name').value.trim(),
      abrangencia:document.getElementById('holiday-scope').value,
      regraTrabalho:document.getElementById('holiday-rule').value,
      reduzCarga:document.getElementById('holiday-reduces-load').checked,
      ativo:document.getElementById('holiday-active').checked,
      observacao:document.getElementById('holiday-note').value.trim()
    });

    toast('Feriado salvo e carga prevista atualizada.');
    resetHolidayForm();
    await renderCalendar();
  }catch(error){
    toast(errorText(error),'warn');
    console.error(error);
  }finally{
    if(button)button.disabled=false;
  }
}

async function deleteHolidayFromForm(){
  const id=document.getElementById('holiday-id').value;
  if(!id)return;

  if(!confirm('Excluir este feriado do calendário da empresa?'))return;

  try{
    await window.PlenitudeDB.deleteCompanyHoliday(id);
    toast('Feriado excluído.');
    resetHolidayForm();
    await renderCalendar();
  }catch(error){
    toast(errorText(error),'warn');
    console.error(error);
  }
}

function holidayRuleLabel(rule){
  return ({
    banco_simples:'Banco simples',
    banco_dobro:'Banco em dobro',
    folha:'Pagamento em folha',
    normal:'Dia normal'
  })[rule]||rule;
}

async function renderCalendar(){
  const year=calendarCursor.getFullYear();
  const month=calendarCursor.getMonth();
  const first=new Date(year,month,1);
  const last=new Date(year,month+1,0);
  const start=localDateKey(first);
  const end=localDateKey(last);

  const requests=[
    window.PlenitudeDB.companyHolidays(start,end)
  ];

  if(CALENDAR_STATE.employee){
    requests.push(
      window.PlenitudeDB.occurrencesForRange(
        CALENDAR_STATE.employee.id,
        start,
        end
      ),
      window.PlenitudeDB.marksForRange(start,end)
    );
  }

  const results=await Promise.all(requests);
  CALENDAR_STATE.holidays=results[0]||[];

  if(CALENDAR_STATE.employee){
    CALENDAR_STATE.events=results[1]||[];
    CALENDAR_STATE.marks=results[2]||[];
  }else{
    CALENDAR_STATE.events=[];
    CALENDAR_STATE.marks=[];
  }

  const holidaysByDate={};
  CALENDAR_STATE.holidays.forEach(item=>{
    holidaysByDate[item.data]=item;
  });

  const eventsByDate={};
  CALENDAR_STATE.events.forEach(event=>{
    eventsByDate[event.data_inicio]=event;
  });

  const marksByDate={};
  CALENDAR_STATE.marks
    .filter(mark=>
      !CALENDAR_STATE.employee||
      mark.funcionario_id===CALENDAR_STATE.employee.id
    )
    .forEach(mark=>{
      (marksByDate[mark.data_local]??=[]).push(mark);
    });

  document.getElementById('cal-title').textContent=
    new Intl.DateTimeFormat('pt-BR',{
      month:'long',
      year:'numeric'
    }).format(first);

  const grid=document.getElementById('calendar-grid');
  grid.innerHTML=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb']
    .map(day=>`<div class="cal-weekday">${day}</div>`)
    .join('');

  for(let index=0;index<first.getDay();index++){
    grid.insertAdjacentHTML(
      'beforeend',
      '<div class="cal-day muted-day"></div>'
    );
  }

  for(let day=1;day<=last.getDate();day++){
    const date=new Date(year,month,day);
    const key=localDateKey(date);
    const event=eventsByDate[key];
    const holiday=holidaysByDate[key];
    const marks=marksByDate[key]||[];
    const today=key===localDateKey();

    grid.insertAdjacentHTML(
      'beforeend',
      `<button class="cal-day
        ${today?'today':''}
        ${event?'has-event':''}
        ${holiday?'has-holiday':''}
        ${marks.length?'has-punch':''}
        ${holiday&&!holiday.ativo?'holiday-inactive':''}"
        data-date="${key}">
        <span>${day}</span>
        ${marks.length?`<small>${marks.length}/4 pontos</small>`:''}
        ${holiday?`<em class="holiday-name">🎉 ${holiday.nome}</em>`:''}
        ${event?`<em>${occurrenceTypeFromDb[event.tipo]||event.tipo}</em>`:''}
      </button>`
    );
  }

  grid.querySelectorAll('[data-date]').forEach(button=>{
    button.onclick=()=>{
      const key=button.dataset.date;
      const event=eventsByDate[key];
      const holiday=holidaysByDate[key];

      document.getElementById('event-date').value=key;
      document.getElementById('event-type').value=
        event
          ?occurrenceTypeFromDb[event.tipo]||'Folga'
          :'Folga';
      document.getElementById('event-note').value=event?.descricao||'';

      if(holiday){
        fillHolidayForm(holiday);
      }else{
        resetHolidayForm();
        document.getElementById('holiday-date').value=key;
      }
    };
  });

  renderHolidayMonthList();
}

function renderHolidayMonthList(){
  const list=document.getElementById('holiday-month-list');
  const rows=CALENDAR_STATE.holidays||[];

  document.getElementById('holiday-month-count').textContent=
    String(rows.length);

  list.innerHTML=rows.length
    ?rows.map(item=>`
      <button type="button" class="holiday-list-item ${item.ativo?'':'inactive'}"
        data-holiday-id="${item.id}">
        <span class="holiday-list-date">
          ${new Intl.DateTimeFormat('pt-BR',{
            day:'2-digit',
            month:'short'
          }).format(dateFromKey(item.data))}
        </span>
        <span>
          <strong>${item.nome}</strong>
          <small>
            ${item.abrangencia} ·
            ${item.reduz_carga?'retira da carga':'não altera carga'} ·
            ${holidayRuleLabel(item.regra_trabalho)}
          </small>
        </span>
        <b>${item.ativo?'ATIVO':'INATIVO'}</b>
      </button>`
    ).join('')
    :'<div class="mini-empty">Nenhum feriado cadastrado neste mês.</div>';

  list.querySelectorAll('[data-holiday-id]').forEach(button=>{
    button.onclick=()=>{
      const holiday=rows.find(item=>item.id===button.dataset.holidayId);
      if(holiday)fillHolidayForm(holiday);
    };
  });
}



async function initAjustes(){
 const context=await initCommon(['administrador']);if(!context)return;
 const filter=document.getElementById('adjustment-filter');
 const params=new URLSearchParams(location.search);
 const requestedStatus=params.get('status');
 const queueMode=params.get('fila')==='1';

 if(requestedStatus && [...filter.options].some(option=>option.value===requestedStatus)){
   filter.value=requestedStatus;
 }

 function focusFirstPending(){
   if(!queueMode)return;
   const first=document.querySelector('.adjustment-admin-card[data-status="pendente"]');
   if(!first)return;
   first.classList.add('queue-current');
   first.scrollIntoView({behavior:'smooth',block:'center'});
   const textarea=first.querySelector('textarea');
   if(textarea)setTimeout(()=>textarea.focus({preventScroll:true}),300);
 }

 async function render(){
  try{
   const rows=await window.PlenitudeDB.adminAdjustmentRequests(filter.value||null);
   const list=document.getElementById('adjustments-list');
   const pendingRows=rows.filter(row=>row.status==='pendente');
   document.getElementById('adjustment-count').textContent=`${pendingRows.length} pendentes`;
   document.getElementById('adjustments-empty').style.display=rows.length?'none':'block';

   if(queueMode && pendingRows.length===0){
     list.innerHTML=`
      <div class="queue-complete">
       <div class="icon">✓</div>
       <h3>Nenhum ajuste pendente</h3>
       <p>A fila de análise foi concluída.</p>
       <a class="btn primary" href="admin.html">Voltar ao painel</a>
      </div>`;
     document.getElementById('adjustments-empty').style.display='none';
     return;
   }

   list.innerHTML=rows.map(r=>{
    const queueIndex=pendingRows.findIndex(item=>item.id===r.id);
    return `
    <article class="adjustment-admin-card" data-status="${r.status}" data-adjustment-id="${r.id}">
     <div class="adjustment-admin-main">
      <div class="request-heading">
       <div><small>${r.matricula||'—'}</small><h3>${r.funcionario_nome}</h3></div>
       <span class="request-status ${r.status}">${r.status}</span>
      </div>
      ${queueMode&&r.status==='pendente'?`<div class="queue-position">Ajuste ${queueIndex+1} de ${pendingRows.length}</div>`:''}
      <div class="request-kind ${r.modalidade||'inclusao'}">${r.modalidade==='correcao'?'CORREÇÃO DE HORÁRIO':'MARCAÇÃO NÃO REGISTRADA'}</div>
      <div class="request-facts">
       <span><b>Data</b>${new Date(r.data_marcacao+'T12:00:00').toLocaleDateString('pt-BR')}</span>
       <span><b>Marcação</b>${labelForMarkType(r.tipo_marcacao)}</span>
       ${r.modalidade==='correcao'
         ?`<span><b>Horário atual</b>${String(r.horario_original||'—').slice(0,5)}</span><span><b>Solicitado</b>${String(r.horario_solicitado).slice(0,5)}</span>`
         :`<span><b>Horário solicitado</b>${String(r.horario_solicitado).slice(0,5)}</span>`}
      </div>
      <p>${r.justificativa}</p>
      ${r.resposta_administrador?`<div class="admin-response"><b>Resposta:</b> ${r.resposta_administrador}</div>`:''}
     </div>
     ${r.status==='pendente'?`
      <div class="request-actions">
       <textarea id="response-${r.id}" placeholder="Resposta opcional para a funcionária"></textarea>
       <button class="btn primary" data-decision="aprovada" data-id="${r.id}">${r.modalidade==='correcao'?'Aprovar correção':'Aprovar e incluir ponto'}</button>
       <button class="btn outline danger" data-decision="rejeitada" data-id="${r.id}">Rejeitar</button>
      </div>`:''}
    </article>`;
   }).join('');

   list.querySelectorAll('[data-decision]').forEach(button=>button.onclick=async()=>{
    const decision=button.dataset.decision;
    const id=button.dataset.id;
    const response=document.getElementById(`response-${id}`)?.value||'';
    const card=button.closest('.adjustment-admin-card');
    if(!confirm(decision==='aprovada'?(card?.querySelector('.request-kind.correcao')?'Aprovar a correção do horário desta marcação?':'Aprovar e criar esta marcação?'):'Rejeitar esta solicitação?'))return;
    card?.querySelectorAll('button').forEach(item=>item.disabled=true);
    try{
     await window.PlenitudeDB.decideAdjustment(id,decision,response);
     toast(decision==='aprovada'?(card?.querySelector('.request-kind.correcao')?'Correção aprovada e horário atualizado.':'Ajuste aprovado e ponto incluído.'):'Solicitação rejeitada.');
     await render();
    }catch(error){
     toast(errorText(error),'warn');
     card?.querySelectorAll('button').forEach(item=>item.disabled=false);
    }
   });

   focusFirstPending();
  }catch(error){
   toast(errorText(error),'warn');
   console.error(error);
  }
 }

 filter.onchange=()=>{
   const url=new URL(location.href);
   if(filter.value)url.searchParams.set('status',filter.value);
   else url.searchParams.delete('status');
   history.replaceState({},'',url);
   render();
 };
 document.getElementById('refresh-adjustments').onclick=render;
 await render();
}


/* RC5.59 — vínculo explícito entre painel e ponto */
document.addEventListener('click',event=>{
  const link=event.target.closest(
    '#dashboard-open-point, a[data-page="ponto"]'
  );

  if(!link)return;

  const selected=
    document.getElementById('dashboard-employee-global')?.value||
    localStorage.getItem('plenitude-dashboard-employee');

  if(!selected)return;

  const url=new URL(link.href,location.href);
  url.searchParams.set('funcionario',selected);
  link.href=url.toString();
});
