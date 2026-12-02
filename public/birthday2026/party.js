const quiz = [
  [
    "Ким я був у своєму жартівливому резюме?",
    "Гусиним фермером"
  ],
  [
    "Що я роблю з невдалими дублями своїх навчальних відео?",
    "Монтую з них окремі ролики"
  ],
  [
    "Для якого пристрою я колись писав програми на асемблері?",
    "Бортового комп’ютера авто"
  ],
  [
    "Де я зберігаю свої дописи й публікації?",
    "На GitHub"
  ],
  [
    "Скільки ШІ-агентів працювало в мене у Slack?",
    "Від 10 до 50"
  ],
  [
    "Що можна робити в застосунку Mimeon?",
    "Спілкуватися без слів"
  ],
  [
    "Який онлайн-бізнес я колись мав?",
    "Обмінник електронних валют"
  ],
  [
    "Скільки в мене непрочитаних вхідних листів?",
    "10 000 або більше"
  ],
  [
    "На чому зроблений сайт PMCoffeeTime.Online?",
    "Lovable"
  ],
  [
    "Що я роблю, коли отримую відмову від рекрутера?",
    "відмовляюсь приймати відмову"
  ],
  [
    "Про кого збирає інформацію мій проєкт MoneyScan?",
    "Про стартапи, які отримали інвестиції"
  ],
  [
    "Скільки символів я в середньому набираю на клавіатурі за добу?",
    "25 000 або більше"
  ],
  [
    "Хто є маскотом застосунку Mimeon?",
    "Хамелеон-мім"
  ],
  [
    "Яким із цих ШІ-інструментів я користувався найбільше?",
    "Copilot"
  ],
  [
    "Скільки формул я згенерував із ШІ для одного тестового завдання?",
    "100 000–499 999"
  ],
  [
    "Яку особливість я задумав для свого персонального сайту?",
    "Без UI, тільки MCP"
  ],
  [
    "У якій із цих соцмереж є сторінка Mimeon?",
    "Snapchat"
  ],
  [
    "Чим я користуюся для автоматизації ботів?",
    "Google Sheets"
  ],
  [
    "Скільки вакансій мої агенти просканували за два місяці?",
    "10 000 або більше"
  ],
  [
    "Яке правило діє для моїх Telegram-ботів?",
    "Писати лише з 8 ранку до 8 вечора"
  ],
  [
    "Скільки підписників у мене в LinkedIn?",
    "5 000–49 999"
  ],
  [
    "Скільки пікселів я проскролюю за робочу добу?",
    "2 000 000 або більше"
  ],
  [
    "Яку мелодію я ставлю у своїх відео?",
    "«У печері гірського короля»"
  ],
  [
    "Скільки мемчиків про проєктний менеджмент я створив?",
    "Більше 1 000"
  ]
];
const stories = [
  ['Гусиний фермер','Ханік Щасливий. Рекомендацію мені дав сусідський півень.','quote','«Він єдина людина, яку я відпускав у свій ставок без нагляду».'],
  ['Антимонтаж','Перші 15 секунд ролика з невдалих дублів.','film'],
  ['Бортовий комп’ютер','Колись я програмував мікрочипи для автомобілів.','chips','Асемблер|Мікрочип|Авто'],
  ['GitHub','Дописи мого каналу зберігаються разом із вкладеннями.','post'],
  ['23 агенти','У кожного було ім’я і своя роль. Іноді вони бралися за чужі задачі.','dots'],
  ['Без слів','У Mimeon можна спілкуватися картинками.','mimeon'],
  ['Обмінник валют','Я мав власний обмінник електронних валют і підключав до нього продавців.','chips','Покупець|Обмінник|Продавець'],
  ['18 000+','Непрочитаних вхідних на час підготовки квізу.','quote','Вхідні (18 000+)'],
  ['Lovable','Так з’явився сайт зустрічей PM Coffee Time.','coffee'],
  ['Відмовляюсь приймати відмову','За цим жартом є справжній теплий лист у відповідь.','quote','Дякую, що відповіли!'],
  ['Стартапи з інвестиціями','MoneyScan збирає повідомлення про отримані інвестиції.','chips','Стартап|Раунд|Інвестор'],
  ['25 000+','Символів на клавіатурі в середньому за добу.','chips','Й|Ц|У|К|Е|Н'],
  ['Хамелеон-мім','Ось Мімеон в одній з ігрових сцен.','mimeon'],
  ['Copilot','З чотирьох запропонованих інструментів саме ним я користувався найбільше.','chips','Grok|DeepSeek|✓ Copilot|Bing AI'],
  ['≈106 000 формул','Одне тестове завдання. 16 вкладок у таблиці.','chips','ƒx|16 вкладок|≈106 000'],
  ['Без UI, тільки MCP','Одна з ідей для мого персонального сайту.','quote','MCP'],
  ['Snapchat','Одна із соцмереж, де є сторінка Mimeon.','chips','Mimeon|Snapchat'],
  ['Google Sheets','Моїм ботам знайшлася робота і в таблицях.','chips','A1|B1|C1|D1'],
  ['≈10 900','Вакансій проскановано за два місяці. Після відбору залишилося близько 66.','chips','10 900 вакансій|↓|66 після відбору'],
  ['08:00 — 20:00','У цей час боти самі пишуть користувачам. Час за Києвом.','chips','08:00 ☀|20:00 ☾'],
  ['Близько 30 000','Підписники у LinkedIn. У квізі це діапазон від 5 000 до 49 999.','linkedin'],
  ['2 000 000+ px','Пікселів скролу за одну добу.','screens'],
  ['У печері гірського короля','Едвард Гріг. Короткий мотив для цього вечора.','music'],
  ['Більше 1 000','Один із мемів у моєму каналі.','meme']
];
const projects = [
  ['own','Managerial DNA','Що мої рішення кажуть про мене як про менеджера? Опитувальник допомагає це побачити.','https://mykola.pages.dev/uk/challenge/express/'],
  ['own','Portfolio website','Мій сайт із проєктами, дописами й способами зі мною зв’язатися.','https://mykola.pages.dev/uk/'],
  ['own','JobSearchEngine','Мої інструменти для пошуку вакансій та обліку відгуків.','https://mykola.pages.dev/uk/tools/job-search-engine/'],
  ['own','MoneyScan Project','Збираю оголошення про стартапи, які отримали інвестиції.'],
  ['own','Mimeon','Соціальний застосунок, у якому можна спілкуватися без слів.','https://mimeon.art/'],
  ['team','MyManager Platform','Моя роль — CEO. Команда створює помічника для пошуку роботи й відстеження відгуків.','https://mymgr.app/'],
  ['team','CyberField','Моя роль — COO. Ми працюємо над онлайн-освітою з кібербезпеки.','https://cyberfieldnet-tech.webflow.io/']
];
const prizes = [
  ['Персональний мем','Твоя тема, умови й обмеження. Напиши Миколі, який мем хочеш отримати.'],
  ['Персональна консультація','Одна година з Миколою. Напиши тему і домовтеся про час. Сертифікат покриває всю консультацію.'],
  ['Рік із Managerial DNA','Усі доступні й нові типи опитувань у 2027 році, необмежена кількість спроб до 31 грудня включно. Напиши Миколі для активації.']
];
const byId = id => document.getElementById(id);
function make(tag,text,cls) {
  const node=document.createElement(tag);
  if(text!==undefined) node.textContent=text;
  if(cls) node.className=cls;
  return node;
}
function link(text,url) {
  const a=make('a',text); a.href=url; a.target='_blank'; a.rel='noopener'; return a;
}
function picture(src,alt) { const i=make('img'); i.src=src; i.alt=alt; return i; }
function playMotif(button) {
  const context=new AudioContext();
  context.resume().then(()=>{
    const notes=[59,61,62,64,66,62,66,65,61,65,64,60,64,59,61,62,64,66,62,66,71,69,66,62,66,69];
    const lengths=[1,1,1,1,1,1,2,1,1,2,1,1,2,1,1,1,1,1,1,2,1,1,1,1,1,2];
    let time=context.currentTime+.05;
    notes.forEach((note,i)=>{
      const tone=context.createOscillator(), gain=context.createGain(), duration=lengths[i]*.16;
      tone.type='triangle'; tone.frequency.value=440*2**((note-69)/12);
      gain.gain.setValueAtTime(.0001,time); gain.gain.exponentialRampToValueAtTime(.16,time+.014);
      gain.gain.exponentialRampToValueAtTime(.0001,time+duration-.018);
      tone.connect(gain); gain.connect(context.destination); tone.start(time); tone.stop(time+duration);
      time+=duration;
    });
    button.disabled=true; setTimeout(()=>{context.close();button.disabled=false;},1000*(time-context.currentTime+.1));
  }).catch(()=>{button.textContent='Увімкніть звук у браузері';context.close();});
}
function artwork(type,extra) {
  const a=make('div',undefined,'art');
  if(type==='quote') a.append(make('div',extra,'quote'));
  if(type==='chips'){const box=make('div',undefined,'chips');extra.split('|').forEach(x=>box.append(make('span',x)));a.append(box);}
  if(type==='dots'){const dots=make('div',undefined,'dots');dots.setAttribute('aria-label','23 агенти');for(let i=0;i<23;i++) dots.append(make('i'));a.append(dots);}
  if(type==='film'){const v=make('video');v.src='outtakes.mp4';v.poster='still.webp';v.controls=true;v.playsInline=true;v.preload='metadata';v.setAttribute('aria-label','Перші 15 секунд антимонтажу');a.append(v);}
  if(type==='meme'||type==='post'){a.append(picture(type==='post'?'winter.webp':'role.webp',type==='post'?'Мем про перший день зими':'Мем про професійного координатора хаосу'),link('Допис у Telegram ↗','https://t.me/outstanding_pm/'+(type==='post'?'2365':'2366')));}
  if(type==='mimeon') a.append(picture('mimeon.webp','Мімеон верхи на золотій монеті'),link('Відкрити Mimeon ↗','https://mimeon.art/'));
  if(type==='coffee') a.append(picture('../assets/logos/pm-coffee-time.jpg','Логотип PM Coffee Time'),link('Сайт зустрічей ↗','https://pmcoffeetime.online/'));
  if(type==='linkedin') a.append(link('Микола у LinkedIn ↗','https://www.linkedin.com/in/hanizex/'));
  if(type==='screens'){a.append(make('strong','≈1 852 екрани','quote'),make('span','Якщо висота екрана 1 080 px.'));}
  if(type==='music'){const b=make('button','▶ Послухати мотив','reveal');b.onclick=()=>playMotif(b);a.append(b);}
  return a;
}
let current=0; const jump=byId('jump');
quiz.forEach((_,i)=>jump.add(new Option(String(i+1).padStart(2,'0')+' / 24',String(i))));
function show(index){
  current=index;jump.value=String(index);byId('prev').disabled=index===0;byId('next').disabled=index===quiz.length-1;
  const [big,note,type,extra]=stories[index];
  const root=byId('slide'),toggle=make('button','Показати відповідь','reveal');
  const result=make('div',undefined,'result');result.hidden=true;result.id='answer';
  toggle.setAttribute('aria-controls','answer');toggle.setAttribute('aria-expanded','false');
  toggle.onclick=()=>{
    result.hidden=!result.hidden;
    if(!result.hidden&&!result.children.length){const left=make('div');left.append(make('div',big,'big'),make('p',note));result.append(left,artwork(type,extra));}
    if(result.hidden)result.querySelector('video')?.pause();
    toggle.setAttribute('aria-expanded',String(!result.hidden));toggle.textContent=result.hidden?'Показати відповідь':'Сховати відповідь';
  };
  root.replaceChildren(make('h3',quiz[index][0]),toggle,result);
}
byId('prev').onclick=()=>show(current-1);byId('next').onclick=()=>show(current+1);jump.onchange=()=>show(Number(jump.value));show(0);
projects.forEach(([group,name,desc,url])=>{const d=make('details');d.append(make('summary',name),make('p',desc));if(url)d.append(link('Відкрити ↗',url));byId(group).append(d);});
const key='mykola-birthday-prizes-2026-v1';
function newDraw(){const order=[0,1,2];for(let i=2;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}return {order,open:[false,false,false]};}
function readDraw(){try{const s=JSON.parse(sessionStorage.getItem(key));if(s&&s.order?.length===3&&s.order.slice().sort().join()==='0,1,2'&&s.open?.length===3&&s.open.every(x=>typeof x==='boolean'))return s;}catch{}return newDraw();}
let draw=readDraw();
function renderDraw(){
  try{sessionStorage.setItem(key,JSON.stringify(draw));}catch{}
  const buttons=draw.order.map((prize,i)=>{const b=make('button'),letter=['А','Б','В'][i];b.disabled=draw.open[i];b.className=b.disabled?'open':'closed';
    b.setAttribute('aria-label',b.disabled?prizes[prize][0]:'Відкрити конверт '+letter);
    b.append(make('strong',b.disabled?prizes[prize][0]:letter));if(b.disabled)b.append(make('span',prizes[prize][1]));
    b.onclick=()=>{draw.open[i]=true;renderDraw();};return b;
  });byId('envelopes').replaceChildren(...buttons);
}
byId('reset').onclick=()=>{if(confirm('Перемішати конверти й почати новий розіграш?')){draw=newDraw();renderDraw();}};renderDraw();
