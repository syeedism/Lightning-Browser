export type PageScript = { id: string; name: string; detail: string; code: string; enabled: boolean; builtin: boolean };

export type StepType = "click" | "type" | "wait" | "scroll";
export type Step = { id: string; type: StepType; target: string; value: string };
export type RunResult = { ok: boolean; message: string; at: number };
export type Automation = { id: string; title: string; steps: Step[]; repeat: number; result?: RunResult };

const css = (rules: string) =>
  `var s=document.createElement('style');s.textContent=${JSON.stringify(rules)};(document.head||document.documentElement).appendChild(s);`;

export const builtinScripts: PageScript[] = [
  {
    id: "hide-ads",
    name: "Hide ads",
    detail: "Hides common ad slots and sponsored blocks.",
    enabled: true,
    builtin: true,
    code: css(
      ".adsbygoogle,[id^='google_ads'],[id*='ad-container'],[class*='ad-banner'],[class*='sponsored'],[data-ad-unit],iframe[src*='doubleclick'],iframe[src*='googlesyndication']{display:none!important}",
    ),
  },
  {
    id: "dark-pages",
    name: "Dark pages",
    detail: "Turns bright pages dark and keeps pictures as they are.",
    enabled: false,
    builtin: true,
    code: css("html{filter:invert(1) hue-rotate(180deg)!important;background:#fff}img,video,picture,canvas,svg image{filter:invert(1) hue-rotate(180deg)!important}"),
  },
];

/** One script for a page load: every enabled script, each kept from breaking the others. */
export function buildPageScript(scripts: PageScript[]): string {
  const parts = scripts.filter((s) => s.enabled).map((s) => `try{(function(){${s.code}\n})();}catch(e){}`);
  return `${parts.join("\n")}\ntrue;`;
}

export function describeStep(step: Step): string {
  if (step.type === "click") return `Tap ${step.target}`;
  if (step.type === "type") return `Type "${step.value}" into ${step.target}`;
  if (step.type === "wait") return `Wait ${step.value} ms`;
  return `Scroll ${step.value} px`;
}

/** Runs the steps inside the page and reports back what really happened; a missing target stops the run. */
export function buildAutomationScript(a: Automation): string {
  const steps = JSON.stringify(a.steps.map(({ type, target, value }) => ({ type, target, value })));
  return `(async function(){
var post=function(o){o.kind='automation';o.id=${JSON.stringify(a.id)};window.ReactNativeWebView.postMessage(JSON.stringify(o));};
var sleep=function(ms){return new Promise(function(r){setTimeout(r,ms);});};
var steps=${steps};var done=0;
try{
for(var r=0;r<${Math.max(1, a.repeat)};r++){
for(var i=0;i<steps.length;i++){var s=steps[i];
if(s.type==='wait'){await sleep(parseInt(s.value,10)||0);}
else if(s.type==='scroll'){window.scrollBy({top:parseInt(s.value,10)||0,behavior:'smooth'});await sleep(350);}
else{var el=document.querySelector(s.target);
if(!el)throw new Error('Nothing on this page matches '+s.target);
if(s.type==='click'){el.click();}
else{var proto=el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
var set=Object.getOwnPropertyDescriptor(proto,'value');
if(set&&set.set){set.set.call(el,s.value);}else{el.value=s.value;}
el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));}
await sleep(150);}
done++;}}
post({ok:true,message:'Finished '+done+' steps'});
}catch(e){post({ok:false,message:'Stopped after '+done+' steps. '+(e&&e.message?e.message:e)});}
})();true;`;
}
