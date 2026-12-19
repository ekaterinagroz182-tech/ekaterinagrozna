"use strict";

const byId=id=>document.getElementById(id);
const storageKey="oge-form8-control-v1";
let saved;
try {saved=JSON.parse(localStorage.getItem(storageKey));} catch {}
let current=Number.isInteger(saved?.current)&&cards[saved.current] ? saved.current : 0;
let mode=saved?.mode==="guided" ? "guided" : "exam";
const progress=saved?.progress || {};
const student=byId("student");
setupStudentName(student);
const timer=createVariantTimer("oge-form8-control-time-v1",byId("elapsed"));
let showDetails=false;

function persist() {
  try {localStorage.setItem(storageKey,JSON.stringify({current,mode,progress}));} catch {}
}
function fresh() {
  return {submitted:false,finishedAt:null,answers:cards[current].items.map(()=>({answer:"",removed:[]}))};
}
function state() {return progress[current+"-"+mode] ??= fresh();}
function normalize(value) {
  return value.toLowerCase().replace(/’/g,"'")
    .replace(/won't/g,"will not").replace(/can't/g,"cannot").replace(/n't/g," not")
    .replace(/'ve/g," have").replace(/'re/g," are").replace(/'m/g," am")
    .replace(/'ll/g," will").replace(/'d/g," would").replace(/\s+/g,"");
}
function isRight(item,value) {
  const submitted=normalize(value);
  return Boolean(submitted)&&item.keys.some(key=>normalize(key)===submitted ||
    (normalize(key).startsWith("has") && submitted===normalize(key.replace(/^has /,"'s "))));
}
function report() {
  const card=cards[current];
  const st=state();
  const score=card.items.filter((item,index)=>isRight(item,st.answers[index].answer)).length;
  const complete=st.submitted;
  const attempts=st.answers.map((row,index)=>countAttempts(mode,row.answer,row.removed,isRight(card.items[index],row.answer)));
  const errors=card.items.flatMap((item,i)=>{
    const row=st.answers[i];
    const wrong=mode==="exam" ? (isRight(item,row.answer)?[]:[row.answer||"пропуск"]) : [...row.removed,...(st.submitted&&!isRight(item,row.answer)?["пропуск"]:[])];
    return wrong.length?[{index:i,wrong,item}]:[];
  });
  return {card,st,score,complete,attempts,errors};
}
function setCompleteDate() {
  if(report().complete)state().finishedAt ??= new Date().toISOString();
}
function scoreText(t) { return t.score+" из "+t.card.items.length; }
function attemptsText(t) {return "Попыток "+t.attempts.reduce((sum,n)=>sum+n,0)+" · "+t.attempts.map((n,i)=>(i+1)+": "+n).join(" · ");}
function errorLine(entry) {return "№ "+(entry.index+1)+" · "+entry.wrong.join(", ")+" → "+entry.item.keys.join(" / ");}
function renderReport() {
  const t=report();
  byId("score").textContent=mode==="exam"&&!t.complete?"":"Верно "+scoreText(t);
  byId("result").hidden=!t.complete;
  byId("download").hidden=!t.complete;
  if(!t.complete)return;
  byId("resultHeading").textContent="Карточка "+t.card.id+" — "+scoreText(t);
  byId("attempts").textContent=attemptsText(t);
  const details=byId("details");
  details.replaceChildren();
  if(!t.errors.length)details.textContent="Все задания выполнены верно.";
  else {
    const list=document.createElement("ul");
    t.errors.forEach(entry=>{
      const li=document.createElement("li"), heading=document.createElement("strong"), why=document.createElement("p");
      heading.textContent=errorLine(entry);why.textContent=entry.item.why;
      li.append(heading,why);list.append(li);
    });
    details.append(list);
  }
  setExplanationVisibility(byId("explain"),details,showDetails);
}
function displayPassage() {
  const card=cards[current], st=state(), passage=byId("passage");
  passage.replaceChildren();
  card.items.forEach((item,index)=>{
    const row=st.answers[index], exam=mode==="exam";
    const gap=document.createElement("span");gap.className="gap";
    const label=document.createElement("label"), control=document.createElement(exam?"input":"select");
    control.id="gap-"+(index+1);label.htmlFor=control.id;
    label.textContent=(index+1)+" · "+item.cue;
    control.setAttribute("aria-label","Задание "+(index+1)+" "+item.cue);
    if(exam) {
      control.type="text";control.autocomplete="off";control.spellcheck=false;control.autocapitalize="none";
      control.value=row.answer;control.readOnly=st.submitted;
      if(st.submitted) {
        const right=isRight(item,row.answer);
        control.classList.add(right?"right":"wrong");
        if(!right)control.setAttribute("aria-invalid","true");
      }
      control.addEventListener("input",()=>{row.answer=control.value;persist();});
    } else {
      const blank=new Option("Выбрать","");blank.disabled=true;
      const update=()=>{
        control.replaceChildren(blank,...item.choices.filter(x=>!row.removed.includes(x)).map(x=>new Option(x,x)));
        control.value=row.answer;
        control.disabled=st.submitted||isRight(item,row.answer);
        control.classList.toggle("right",isRight(item,row.answer));
      };
      control.addEventListener("change",()=>{
        const value=control.value;
        if(isRight(item,value)) {row.answer=value;byId("feedback").textContent="№ "+(index+1)+" · Верно";}
        else {row.removed.push(value);byId("feedback").textContent="№ "+(index+1)+" · Попробуйте ещё раз";}
        update();setCompleteDate();renderReport();persist();
      });
      update();
    }
    gap.append(label,control);
    const fragment=card.parts[index];
    passage.append(index===0?fragment:fragment.replace(/^(?=[A-Za-z])/," "),gap);
  });
  const tail=card.parts.at(-1);
  passage.append(tail.replace(/^(?=[A-Za-z])/," "));
}
function render() {
  const card=cards[current];
  byId("card").value=String(current);
  byId("heading").textContent="Карточка "+card.id;
  byId("guided").setAttribute("aria-pressed",String(mode==="guided"));
  byId("exam").setAttribute("aria-pressed",String(mode==="exam"));
  timer.select(mode+"-"+current,state().submitted);
  byId("finish").disabled=state().submitted;
  byId("finish").textContent=state().submitted?"Завершено":"Завершить";
  byId("previous").disabled=current===0;byId("next").disabled=current===cards.length-1;
  byId("feedback").textContent="";
  displayPassage();renderReport();
}
function navigate(index) {current=index;showDetails=false;render();persist();}
cards.forEach((card,index)=>byId("card").add(new Option(String(card.id),String(index))));
byId("card").onchange=()=>navigate(Number(byId("card").value));
byId("previous").onclick=()=>navigate(current-1);
byId("next").onclick=()=>navigate(current+1);
byId("guided").onclick=()=>{mode="guided";navigate(current);};
byId("exam").onclick=()=>{mode="exam";navigate(current);};
byId("finish").onclick=()=>{
  if(state().submitted)return;
  timer.finish();
  state().submitted=true;setCompleteDate();showDetails=true;render();persist();byId("result").focus();
};
byId("explain").onclick=()=>{showDetails=!showDetails;setExplanationVisibility(byId("explain"),byId("details"),showDetails);};
byId("download").onclick=()=>{
  const t=report();
  if(!t.complete)return;
  const lines=["ОГЭ · Контрольная версия",byId("resultHeading").textContent,...studentReportLines(student,t.st.finishedAt),
    mode==="exam"?"Как на ОГЭ":"С выбором ответа",timer.reportLine(),attemptsText(t),"",t.errors.length?"Разбор ошибок":"Все задания выполнены верно."];
  for(const entry of t.errors)lines.push(errorLine(entry),entry.item.why,"");
  downloadResult("OGE-Control-Card-"+t.card.id+".pdf",lines);
};
render();
