// Generates the order-flow pages in English and Ukrainian from one set of strings:
//   /pay/ /book/ /done/ /privacy/ /terms/        and        /uk/pay/ /uk/book/ /uk/done/ /uk/privacy/ /uk/terms/
// Logic is identical in both languages (see the inline scripts); only strings and next-step URLs differ.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { siteHeader } from './config.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://mykola.pp.ua';
const CALENDLY = 'https://calendly.com/hanizex/1-hour-meeting';
const EMAIL = 'hanizex@gmail.com';
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');


// Managerial DNA service ladder (content/mdna-packages.json, shown on /consult/management-dna/): the consult page links
// here with ?pkg=<id>, and the request form then names the package and its price.
const PKG = Object.fromEntries(['en', 'uk'].map((k) => {
  const all = JSON.parse(readFileSync(join(ROOT, 'content', 'mdna-packages.json'), 'utf8'));
  return [k, Object.fromEntries(all[k].items.map((x) => [x.id, { name: x.name, price: x.per ? `${x.price} (${x.per})` : x.price }]))];
}));

const REQ = {
  en: {
    title: 'Request a consultation', h1: 'Request a consultation',
    metaDesc: 'One hour online, €50. Describe your situation briefly. I reply personally within 1-2 working days with a payment link and time slots. No prepayment.',
    lead: 'One hour, online, €50. Tell me briefly about your situation. I will reply personally within 1 to 2 working days with a payment link and available time slots. Nothing is paid in advance.',
    name: 'Your name', contact: 'Email or Telegram', contactPh: 'you@example.com or @username', li: 'LinkedIn profile', liOpt: '(optional if you gave an email or Telegram)', liPh: 'https://www.linkedin.com/in/your-name', msg: 'A few words about the problem', msgPh: 'What is happening, what you have already tried, what result you need.',
    next: 'What happens next', nextList: ['I read your request and reply personally within 1 to 2 working days.', 'I send a payment link and a few time slots, or ask a clarifying question, or suggest a free intro call if we are not a fit yet.', 'You pay, pick a time and send any context. Then we meet online.'],
    send: 'Send request', sending: 'Sending...', note: 'I use these details only to reply to you. See the <a href="/privacy/">privacy page</a> and the <a href="/terms/">terms</a>.',
    thanksH: 'Thank you', thanks: 'I got your request and will write to you personally within 1 to 2 working days. If you do not hear from me, write to ' + EMAIL + '.',
    prefillNote: 'Filled in from your choice. Edit anything you like. Nothing is sent until you press Send.',
    pkgLead: 'Package: {name}, {price}. Tell me briefly about your situation. I will reply personally within 1 to 2 working days to agree the time and payment. Nothing is paid in advance.',
    pkgMsg: 'Package: {name} ({price}).\nMy situation: ',
    errName: 'Please enter your name.', errContact: 'Please enter an email or a Telegram @username, or a LinkedIn profile link.', errLi: 'Please paste a link to your LinkedIn profile.', errMsg: 'Please describe the problem in a few words (at least 10 characters).', errSend: 'Could not send the request. Please try again, or write to ' + EMAIL + '.',
  },
  uk: {
    title: 'Запит на консультацію', h1: 'Запит на консультацію',
    metaDesc: 'Одна година онлайн, €50. Коротко опишіть ситуацію. Відповім особисто за 1-2 робочі дні з посиланням на оплату та слотами. Без передоплати.',
    lead: 'Одна година, онлайн, €50. Коротко опишіть свою ситуацію. Я відповім особисто протягом 1-2 робочих днів з посиланням на оплату та вільними слотами. Наперед нічого платити не потрібно.',
    name: 'Ваше ім\'я', contact: 'Email або Telegram', contactPh: 'you@example.com або @username', li: 'Профіль у LinkedIn', liOpt: '(необов\'язково, якщо вказали email або Telegram)', liPh: 'https://www.linkedin.com/in/your-name', msg: 'Кілька слів про проблему', msgPh: 'Що відбувається, що ви вже пробували, який результат потрібен.',
    next: 'Що буде далі', nextList: ['Я читаю ваш запит і відповідаю особисто протягом 1-2 робочих днів.', 'Надсилаю посилання на оплату та кілька слотів, або уточнююче запитання, або пропоную безкоштовне знайомство, якщо ми ще не підходимо одне одному.', 'Ви сплачуєте, обираєте час і надсилаєте контекст. Потім зустрічаємося онлайн.'],
    send: 'Надіслати запит', sending: 'Надсилаю...', note: 'Ці дані потрібні лише для відповіді вам. Див. <a href="/uk/privacy/">конфіденційність</a> та <a href="/uk/terms/">умови</a>.',
    thanksH: 'Дякую', thanks: 'Я отримав ваш запит і напишу вам особисто протягом 1-2 робочих днів. Якщо відповіді не буде, напишіть на ' + EMAIL + '.',
    prefillNote: 'Заповнено за вашим вибором. Редагуйте що завгодно. Нічого не надсилається, доки ви не натиснете «Надіслати».',
    pkgLead: 'Пакет: {name}, {price}. Коротко опишіть свою ситуацію. Я відповім особисто протягом 1-2 робочих днів, і ми узгодимо час та оплату. Нічого не платите наперед.',
    pkgMsg: 'Пакет: {name} ({price}).\nМоя ситуація: ',
    errName: 'Будь ласка, вкажіть ім\'я.', errContact: 'Вкажіть email або Telegram @username, або посилання на профіль у LinkedIn.', errLi: 'Будь ласка, вставте посилання на ваш профіль у LinkedIn.', errMsg: 'Опишіть проблему кількома словами (щонайменше 10 символів).', errSend: 'Не вдалося надіслати запит. Спробуйте ще раз або напишіть на ' + EMAIL + '.',
  },
};

const TERMS = {
  en: {
    label: 'Terms', title: 'Terms of service', desc: 'Terms for the free intro call and the one-hour consultation.', h1: 'Terms of service', updated: 'Last updated: 22 November 2026.',
    payNote: 'By paying you accept the <a href="/terms/" target="_blank" rel="noopener">terms of service</a>.',
    sections: [
      ['Who provides the service', `The service is provided by Mykola Kalakutskyi, an individual consultant. Contact: <a href="mailto:${EMAIL}">${EMAIL}</a>.`],
      ['The free intro call', 'A free online call where we get to know each other and decide whether a consultation can help with your situation. It costs nothing and commits you to nothing. I may suggest the paid consultation, or tell you it is not the right fit.'],
      ['The consultation', 'One hour (60 minutes) of online consultation on management topics: projects, delivery, products, operations, team and stakeholder problems, startup setup, process audits and interview preparation. The price is €50 per session. The meeting link comes with the calendar invitation.'],
      ['Requesting and paying', 'You send a request through the form. I reply personally with a payment link (Monobank in UAH at a fixed rate, or Revolut in EUR) and available time slots. Nothing is paid in advance. Your slot is confirmed when I see the payment and send the calendar invitation. I may decline a request if I am not the right person for the problem; in that case nothing is charged. Payment providers and banks may charge their own fees.'],
      ['Rescheduling and cancelling', 'You can reschedule or cancel free of charge up to 24 hours before the meeting, and I refund the payment in full if you cancel. If you cancel less than 24 hours before, or do not join within 15 minutes of the start, the session counts as held and is not refunded; I may offer a new time at my discretion. If I need to cancel or move the meeting, you can choose a new time or get a full refund.'],
      ['Refunds', 'Refunds go back to the method you paid with within 7 working days of the request. The amount may differ slightly because of exchange rates or bank fees.'],
      ['What to expect', 'I give you my professional opinion and a list of actions based on what you tell me. I do not guarantee a particular result: the decisions and their outcomes stay with you. This is management and process advice, not legal, tax, financial or medical advice.'],
      ['Confidentiality', 'What you tell me stays between us. I do not record sessions unless we agree otherwise. I do not publish details that could identify you or your company; examples on this site and in my posts are illustrative or anonymised.'],
      ['The free online tracker (test)', 'The online tracker is a free test project. It is provided as is, without guarantees: it may change, pause or stop, and I cannot promise that it finds a particular job or leads to an interview or an offer. There are no legal obligations on either side. You use it at your own discretion, and I keep it running as long as I can. Please check every job and every text before you apply.'],
      ['Your data', 'See the <a href="/privacy/">privacy page</a> for what is stored and for how long.'],
      ['Changes', 'I may update these terms. The version published when you booked applies to your session.'],
    ],
  },
  uk: {
    label: 'Умови', title: 'Умови надання послуг', desc: 'Умови безкоштовного знайомства та годинної консультації.', h1: 'Умови надання послуг', updated: 'Остання редакція: 22 листопада 2026.',
    payNote: 'Сплачуючи, ви погоджуєтеся з <a href="/uk/terms/" target="_blank" rel="noopener">умовами надання послуг</a>.',
    sections: [
      ['Хто надає послугу', `Послугу надає Микола Калакуцький, індивідуальний консультант. Контакт: <a href="mailto:${EMAIL}">${EMAIL}</a>.`],
      ['Безкоштовне знайомство', 'Безкоштовна онлайн-зустріч, на якій ми знайомимося й вирішуємо, чи допоможе консультація у вашій ситуації. Вона нічого не коштує й ні до чого вас не зобов\'язує. Я можу запропонувати платну консультацію або сказати, що вона вам не підходить.'],
      ['Консультація', 'Одна година (60 хвилин) онлайн-консультації з питань менеджменту: проєкти, delivery, продукти, операційна робота, проблеми з командою та стейкхолдерами, запуск стартапу, аудит процесів і підготовка до співбесід. Вартість: €50 за одну сесію. Посилання на зустріч надходить із запрошенням у календарі.'],
      ['Запит і оплата', 'Ви надсилаєте запит через форму. Я відповідаю особисто з посиланням на оплату (Monobank у гривнях за фіксованим курсом або Revolut у євро) та вільними слотами. Наперед нічого платити не потрібно. Час підтверджується, коли я бачу оплату й надсилаю запрошення в календар. Я можу відмовити, якщо не є відповідною людиною для вашої проблеми; тоді оплата не стягується. Платіжні сервіси та банки можуть брати власні комісії.'],
      ['Перенесення та скасування', 'Ви можете безкоштовно перенести або скасувати зустріч не пізніше ніж за 24 години до початку; у разі скасування я повертаю оплату повністю. Якщо ви скасовуєте менш ніж за 24 години або не приєдналися протягом 15 хвилин після початку, сесія вважається проведеною й оплата не повертається; новий час я можу запропонувати на власний розсуд. Якщо зустріч скасовую або переношу я, ви обираєте новий час або отримуєте повне повернення коштів.'],
      ['Повернення коштів', 'Кошти повертаються тим самим способом, яким ви платили, протягом 7 робочих днів після запиту. Сума може трохи відрізнятися через курс валют або комісії банків.'],
      ['Чого очікувати', 'Я даю професійну думку й перелік дій на основі того, що ви розповісте. Я не гарантую конкретного результату: рішення та їхні наслідки залишаються за вами. Це поради з менеджменту й процесів, а не юридичні, податкові, фінансові чи медичні поради.'],
      ['Конфіденційність', 'Те, що ви мені розповідаєте, залишається між нами. Я не записую сесії, якщо ми не домовимося інакше. Я не публікую подробиць, за якими можна впізнати вас чи вашу компанію; приклади на цьому сайті й у моїх дописах є ілюстративними або знеособленими.'],
      ['Безкоштовний онлайн трекер (тест)', 'Онлайн трекер це безкоштовний тестовий проєкт. Він працює «як є», без гарантій: він може змінюватися, призупинятися чи зупинитися, і я не можу пообіцяти, що він знайде конкретну вакансію або приведе до співбесіди чи офера. Жодних юридичних зобов’язань ні в кого з нас немає. Ви користуєтеся ним на власний розсуд, а я підтримую його стільки, скільки зможу. Будь ласка, перевіряйте кожну вакансію й кожен текст перед відправленням.'],
      ['Ваші дані', 'Що зберігається і як довго, дивіться на <a href="/uk/privacy/">сторінці конфіденційності</a>.'],
      ['Зміни', 'Я можу оновлювати ці умови. До вашої сесії застосовується редакція, чинна на момент бронювання.'],
    ],
  },
};

const L = {
  en: {
    lang: 'en', pre: '', name: 'Mykola Kalakutskyi', home: '/', privacy: 'Privacy', backHome: 'Home',
    step: ['Step 1 of 3 · Pay', 'Step 2 of 3 · Book', 'Step 3 of 3 · Confirmation'],
    pay: {
      title: 'Pay for your consultation', h1: 'Pay for your consultation', lead: "€50 for one hour, online. Choose how you'd like to pay.",
      aria: 'Payment method', mono: 'Monobank', monoNote: '(UAH, fixed rate)', rev: 'Revolut', revNote: '(EUR)',
      howMono: 'Pay the consultation in hryvnia at a fixed rate through Monobank.', howRev: 'Pay €50 through Revolut.', open: 'Open payment page',
      personal: 'Please send it as a <strong>personal transfer</strong>. A comment is not needed – I match your payment by the transaction ID below.',
      txLabel: 'Transaction ID', txNote: "– from your bank's receipt after you pay", txPh: 'e.g. the ID shown in the transfer details',
      err: 'Please enter the transaction ID exactly as shown on your receipt (4–64 characters).', go: "I've paid – next: pick a time",
      after: "On the next step you'll book a time. Then I see your payment and accept the invite.",
    },
    book: {
      title: 'Pick a time', h1: 'Pick a time', lead: "Choose a slot for your one-hour consultation. I'll see your payment and accept the invite.",
      s1: 'Open the calendar and pick a slot.', s2: 'In the form, write the details and context of your case, and paste your reference:',
      s3: "Come back here and press \"I've booked\".",
      open: 'Open the calendar', note: 'The calendar opens on Calendly in a new tab. Calendly collects your name, email and message under its own privacy policy.',
      booked: "Booked? Then let me know:", bookedBtn: "I've booked my time", refLabel: 'Your reference',
    },
    done: { title: 'Thank you', h1: "Thank you – it's with me now", lead: "I'll check your payment and your booking, then confirm the meeting. If anything doesn't match, I'll write to you.", back: 'Back to the site' },
    priv: {
      title: 'Privacy', desc: 'What this site collects and why.', h1: 'Privacy',
      sections: [
        ['Visiting the site', 'The site counts visits with simple first-party events (page viewed, button clicked, scrolled halfway). To tell a first visit from a return, it sets its own cookie mk_d with a random code (no name, no IP address), kept up to 13 months; visitors from the EU, the EEA, the UK and Switzerland get it only after they accept analytics, and "Decline" removes it. If you are signed in, events are also linked to your site account, so your visits on different devices count as one person. Without the cookie, the server mixes your IP address and browser details with a secret that changes daily and keeps only a short irreversible code, which cannot follow anyone across days. Each event also stores your IP address and what Cloudflare derives from it: city, region and network (your internet provider or company). This protects the site from bots and abuse and shows where visitors come from. Events are kept without a time limit, so that years can be compared; after 36 months the IP address is shortened (its last part is removed), while city, region and network stay. Events also record your device: browser and its version, operating system, device type (phone, tablet or computer), screen and window size and time zone, and, if a page fails, the error message, so that problems on a particular device can be found and fixed. You can ask me by email to delete your data at any time. Cloudflare Web Analytics adds aggregate, cookie-free statistics (country, referrer, device, page speed). Google Analytics sets cookies (such as _ga) and sends usage data (pages viewed, source, device, approximate location) to Google, which may process it outside the EU. Visitors from the EU, the EEA, the UK and Switzerland are asked first, and nothing from Google is loaded before they accept; for visitors from other countries it loads without a question. Anyone can turn it off at any time with "Cookie settings" in the footer. If your browser sends Global Privacy Control, Google Analytics waits for your answer in any country.'],
        ['Requests and intro calls', 'If you request a consultation, the form sends your name, your email or Telegram username, your LinkedIn link (if you give one) and your message to me as a Telegram notification so I can reply, and stores it with the visit history described above (and your site account if you are signed in) so I can see how you found me. I keep the request, together with the IP address, city, region and network it was sent from, to reply to you, to work with you later and to see which pages and channels bring clients; the IP address is shortened after 36 months; the device it was sent from is recorded as for events. On your request I delete your name, contacts and message; then only the date, source and outcome (for example, paid) stay. If you book a free intro call and tell me who you are, I may add that booking to the same record. Booking a free intro call opens Calendly in a new tab: Calendly collects your name, email and message under its own privacy policy and may set its own cookies there. Payments happen on Monobank or Revolut pages; I never see your card details. The demo tracker in the Tools section keeps what you type in your browser\'s local storage on your own device; none of it is sent to me or to any server, and you can clear it with the reset button or by clearing site data.'],
        ['The online tracker (free test)', 'If you use the free online tracker, your personal data is handled in your own AI chat, on your side. No sensitive information, such as your CV, your Fact Bank or your personal history, is passed to the online tracker. It keeps only what it needs to work for you: your search goals (job titles, places, languages, search terms), the jobs it found for you, their statuses, your notes, and the cover messages and other texts you choose to save on a job card. Your personal link is your key and there is no sign-in or cookie: whoever has the link can open your tracker, so keep it to yourself. You can replace the link or delete everything in the tracker settings at any time, and then your goals, cards and notes are removed. Technically, the tracker runs on Cloudflare, and the daily scan of job boards runs as a scheduled job on GitHub. I look at overall numbers and technical errors to keep it healthy, and I do not use your cards for anything else. If you stop using it for a while, scanning for you simply pauses until you come back.'],
        ['Your account', 'Signing in is optional. You can sign in with Google or Telegram to keep your results on any device; there is no password. We store a random account id, a scrambled form (a keyed hash) of your Google or Telegram account id, the date you signed in, and a hashed sign-in cookie (mk_s) that keeps you signed in on this site for 30 days, plus a cookie (mk_in) that only tells the page you are signed in. From Google or Telegram we also keep your name and profile photo (you can change the name on the Account page; the photo is shown only there), and from Google the email address you signed in with, so the Account page can show which Google account you used. Your email is shown only to you on the Account page: never on DNA cards, shared links or in other features, and we never write to it. We post nothing on your behalf. If you comment on a blog post, the name you give, the text and the date are visible to everyone; we store them with your account id, and a new comment is sent to the site owner in Telegram. You can delete your comment at any time, and deleting the account deletes all your comments. To stop abuse, sign-in starts are counted per IP address with a code that changes daily, and these records are kept only while a sign-in is in progress (up to 10 minutes) and then deleted. On the Account page you can sign out, sign out on all devices, or delete the account, which removes all of the above at once.', 'account'],
        ['Managerial DNA (Express)', 'Managerial DNA keeps what it needs to build your report: your choices, any optional written answers, server timestamps that show how long questions take, and the reports made from them. You don\'t sign up: the tool gives you a private, anonymous account tied to a sign-in cookie in your browser. The cookie is needed for the tool to work and is used for nothing else, and nobody else can open your attempts. On Pause you can copy a private resume link to continue on another device; only a scrambled form of its code is stored. If you sign in to your site account (see "Your account" above), your attempts are linked to it, so you can open them on any device where you sign in. If you open your final result, the name you type, the time you agreed and the title style you choose are saved with that attempt. If you turn on a public link to your final result, a page at mykola.pp.ua/r/ with a random code shows your full name (or your initials, if you untick full name), your titles, levels and domains, the date and the card images made in your browser. Anyone with the link can see it; it never shows your answers or your report. Search engines may show the page only while you allow it: the search box is ticked by default for links made from 30 November 2026 and unticked for older links, and you can change it at any time (search results can take a few days to update). Turning the link off or deleting the attempt deletes the page and its images at once. We also count per day, without any link to you or your attempt: started attempts, progress milestones (questions 1, 2, 6 and 12 reached), finished attempts, final results shown, title styles chosen, share buttons used, public page views (link-preview bots are not counted), attempts started from a shared result and clicks on the consultation button in the report. Written answers are sent to Google Gemini to be scored against the same criteria as the options, so please don\'t include real names of people, clients or companies. The wording of the report is drafted from an anonymous summary with no answers and no name. To stop abuse, new accounts and wrong codes are counted per IP address with a code that changes daily; the IP address itself is not stored, and these counts are deleted after 24 hours. Nothing you store is deleted automatically: it stays until you delete it. Delete removes an attempt with all its answers, its report, its final result and its public page, at once and for good. If you report an unclear question, we keep the question or option, the reason, your note, the language, the test mode and the date. If you are signed in, we also keep your name and the link to your account, so we can thank you for the mistakes we fix; we remove both on request. Without a sign-in the report is not linked to anyone, so we cannot find and delete it later. Please leave names and contacts out of the note.', 'express'],
        ['How long and who to ask', `Requests are kept for up to 12 months, then deleted. To ask about or delete your data, contact me at <a href="mailto:${EMAIL}">${EMAIL}</a>.`],
      ],
    },
  },
  uk: {
    lang: 'uk', pre: '/uk', name: 'Микола Калакуцький', home: '/uk/', privacy: 'Конфіденційність', backHome: 'Головна',
    step: ['Крок 1 з 3 · Оплата', 'Крок 2 з 3 · Бронювання', 'Крок 3 з 3 · Підтвердження'],
    pay: {
      title: 'Оплата консультації', h1: 'Оплата консультації', lead: '€50 за одну годину онлайн. Оберіть, як вам зручно заплатити.',
      aria: 'Спосіб оплати', mono: 'Monobank', monoNote: '(UAH, фіксований курс)', rev: 'Revolut', revNote: '(EUR)',
      howMono: 'Сплатіть консультацію в гривнях за фіксованим курсом через Monobank.', howRev: 'Сплатіть €50 через Revolut.', open: 'Відкрити сторінку оплати',
      personal: 'Будь ласка, надішліть як <strong>особистий переказ</strong>. Коментар не потрібен – я звіряю ваш платіж за ID транзакції нижче.',
      txLabel: 'ID транзакції', txNote: '– з квитанції вашого банку після оплати', txPh: 'напр. ID з деталей переказу',
      err: 'Введіть ID транзакції точно так, як у квитанції (4–64 символи).', go: 'Оплату здійснено – далі: обрати час',
      after: 'На наступному кроці ви оберете час. Потім я бачу вашу оплату й приймаю запрошення.',
    },
    book: {
      title: 'Оберіть час', h1: 'Оберіть час', lead: 'Оберіть слот для вашої годинної консультації. Я побачу вашу оплату й прийму запрошення.',
      s1: 'Відкрийте календар і оберіть слот.', s2: 'У формі напишіть деталі та контекст вашого кейсу й вставте свій код:',
      s3: 'Поверніться сюди й натисніть "Час заброньовано".',
      open: 'Відкрити календар', note: 'Календар відкриється на Calendly в новій вкладці. Calendly збирає ваше ім\'я, email і повідомлення за власною політикою конфіденційності.',
      booked: 'Забронювали? Дайте мені знати:', bookedBtn: 'Час заброньовано', refLabel: 'Ваш код',
    },
    done: { title: 'Дякую', h1: 'Дякую – тепер це в мене', lead: 'Я перевірю вашу оплату й бронювання, а тоді підтверджу зустріч. Якщо щось не збігатиметься, я напишу вам.', back: 'Повернутися на сайт' },
    priv: {
      title: 'Конфіденційність', desc: 'Які дані збирає цей сайт і навіщо.', h1: 'Конфіденційність',
      sections: [
        ['Відвідування сайту', 'Сайт рахує візити простими подіями (сторінку переглянуто, кнопку натиснуто, прокручено до половини). Щоб відрізнити перший візит від повернення, він ставить власний cookie mk_d з випадковим кодом (без імені й IP-адреси) до 13 місяців; відвідувачі з ЄС, ЄЕЗ, Великої Британії та Швейцарії отримують його лише після згоди на аналітику, а «Відхилити» його видаляє. Якщо ви увійшли на сайт, події також прив\'язуються до вашого акаунта, тож ваші візити з різних пристроїв рахуються як одна людина. Без цього cookie сервер змішує вашу IP-адресу та дані браузера із секретом, який змінюється щодня, і зберігає лише короткий незворотний код, який не дозволяє стежити за людиною між днями. Кожна подія також зберігає вашу IP-адресу і те, що Cloudflare визначає за нею: місто, регіон і мережу (ваш інтернет-провайдер або компанію). Це захищає сайт від ботів і зловживань і показує, звідки приходять відвідувачі. Події зберігаються без обмеження строку, щоб можна було порівнювати роки; через 36 місяців IP-адреса скорочується (остання частина видаляється), а місто, регіон і мережа лишаються. Події також фіксують ваш пристрій: браузер і його версію, операційну систему, тип пристрою (телефон, планшет чи комп\'ютер), розмір екрана й вікна, часовий пояс, а якщо сторінка дала збій, то й текст помилки, щоб знаходити й виправляти проблеми на конкретних пристроях. Ви можете будь-коли попросити мене email-ом видалити ваші дані. Cloudflare Web Analytics додає сукупну статистику без cookies (країна, джерело, пристрій, швидкість сторінки). Google Analytics ставить cookies (наприклад, _ga) і передає Google дані про використання (переглянуті сторінки, джерело, пристрій, приблизне місцезнаходження), які Google може обробляти поза ЄС. Відвідувачів з ЄС, ЄЕЗ, Великої Британії та Швейцарії спершу питаємо, і нічого від Google не завантажується, доки вони не погодились; для відвідувачів з інших країн він завантажується без питання. Вимкнути його можна будь-коли через "Налаштування cookies" у футері. Якщо ваш браузер надсилає Global Privacy Control, Google Analytics чекає на вашу відповідь у будь-якій країні.'],
        ['Запити й знайомство', 'Якщо ви надсилаєте запит на консультацію, форма передає мені ваше ім\'я, email або Telegram-нік, посилання на LinkedIn (якщо ви його вказали) і повідомлення як сповіщення в Telegram, щоб я міг відповісти, і зберігає його разом з історією візитів, описаною вище (і вашим акаунтом на сайті, якщо ви увійшли), щоб я бачив, як ви мене знайшли. Я зберігаю запит разом з IP-адресою, містом, регіоном і мережею, з яких його надіслано, щоб відповісти вам, працювати з вами далі й бачити, які сторінки та канали приводять клієнтів; IP-адреса скорочується через 36 місяців; пристрій, з якого його надіслано, фіксується так само, як для подій. На ваше прохання я видаляю ваше ім\'я, контакти й повідомлення; тоді лишаються тільки дата, джерело і результат (наприклад, оплачено). Якщо ви записалися на безкоштовне знайомство, я можу додати цей запис до того самого журналу. Запис на безкоштовне знайомство відкриває Calendly в новій вкладці: Calendly збирає ваше ім\'я, email і повідомлення за власною політикою конфіденційності та може встановлювати там свої cookies. Оплата відбувається на сторінках Monobank або Revolut; я ніколи не бачу даних вашої картки. Демо-трекер у розділі Інструменти зберігає введене у локальному сховищі вашого браузера на вашому пристрої; нічого з цього не надсилається ні мені, ні на жоден сервер, а очистити можна кнопкою скидання або очищенням даних сайту.'],
        ['Онлайн трекер (безкоштовний тест)', 'Якщо ви користуєтеся безкоштовним онлайн трекером, ваші персональні дані обробляються у вашому власному AI-чаті, у вас. В онлайн трекер ніяка чутлива інформація, як-от ваше резюме, Банк Фактів чи особиста історія, не передається. Він зберігає лише те, що потрібно для його роботи на вас: ваші пошукові цілі (посади, місця, мови, пошукові терміни), знайдені для вас вакансії, їхні статуси, ваші нотатки, а також супровідні повідомлення та інші тексти, які ви самі вирішили зберегти на картці вакансії. Ваше особисте посилання це ваш ключ, входу й cookies немає: хто має посилання, той може відкрити ваш трекер, тож тримайте його при собі. Ви можете будь-коли замінити посилання або видалити все в налаштуваннях трекера, і тоді ваші цілі, картки й нотатки видаляються. Технічно трекер працює на Cloudflare, а щоденне сканування вакансій запускається як заплановане завдання на GitHub. Я дивлюся на загальні цифри й технічні помилки, щоб усе працювало справно, і не використовую ваші картки ні для чого іншого. Якщо ви на якийсь час перестанете користуватися, сканування для вас просто паузиться, доки ви не повернетеся.'],
        ['Ваш акаунт', 'Вхід необов\'язковий. Ви можете увійти через Google чи Telegram, щоб мати свої результати на будь-якому пристрої; пароля немає. Ми зберігаємо випадковий ідентифікатор акаунта, зашифрований відбиток (хеш із ключем) ідентифікатора вашого облікового запису Google чи Telegram, дату входу і хешований cookie входу (mk_s), який тримає вас у системі на цьому сайті 30 днів, а також cookie (mk_in), що лише повідомляє сторінці, що ви увійшли. Від Google чи Telegram ми також зберігаємо ваше імʼя та фото профілю (імʼя можна змінити на сторінці акаунта; фото показується лише там), а від Google ще й пошту, з якої ви увійшли, щоб сторінка акаунта показувала, яким акаунтом Google ви скористалися. Пошту бачите лише ви на сторінці акаунта: її немає на картках ДНК, за посиланнями чи в інших функціях, і ми ніколи на неї не пишемо. Самі ми нічого не публікуємо. Якщо ви пишете коментар у блозі, підпис, текст і дата видимі всім; ми зберігаємо їх разом з ідентифікатором акаунта, а новий коментар надходить автору сайту в Telegram. Свій коментар можна видалити будь-коли, а з акаунтом видаляються всі ваші коментарі. Щоб запобігти зловживанням, початки входу рахуються за IP-адресою через код, що змінюється щодня, і ці записи зберігаються лише під час входу (до 10 хвилин), а потім видаляються. На сторінці акаунта можна вийти, вийти на всіх пристроях або видалити акаунт, що одразу прибирає все перелічене.', 'account'],
        ['Менеджерська ДНК (Експрес)', 'Менеджерська ДНК зберігає те, що потрібно для вашого звіту: ваші вибори, необов\'язкові письмові відповіді, позначки часу сервера, які показують, скільки триває кожне запитання, і звіти, складені з них. Реєстрація не потрібна: інструмент створює для вас приватний анонімний обліковий запис, прив\'язаний до cookie входу у вашому браузері. Цей cookie потрібен для роботи інструмента й більше ні для чого не використовується, і ніхто інший не може відкрити ваші спроби. На паузі ви можете скопіювати приватне посилання для продовження на іншому пристрої; на сервері зберігається лише зашифрований відбиток його коду. Якщо ви входите у свій акаунт на сайті (див. «Ваш акаунт» вище), ваші спроби пов\'язуються з ним, і ви можете відкрити їх на будь-якому пристрої, де ввійшли. Якщо ви відкриваєте фінальний результат, ім\'я, яке ви ввели, час вашої згоди і вибраний стиль титулу зберігаються разом зі спробою. Якщо ви вмикаєте публічне посилання на фінальний результат, сторінка на mykola.pp.ua/r/ з випадковим кодом показує ваше повне ім\'я (або ініціали, якщо ви знімете позначку повного імені), ваші титули, рівні й домени, дату та зображення картки, створені у вашому браузері. Її бачить кожен, хто має посилання; вона ніколи не показує ваші відповіді чи звіт. Пошукові системи можуть показувати сторінку, лише поки ви це дозволяєте: для посилань, створених від 30 листопада 2026 року, пункт про пошук позначено за замовчуванням, для старіших посилань ні, і ви можете змінити це будь-коли (результати пошуку можуть оновитися за кілька днів). Вимкнення посилання або видалення спроби одразу видаляє сторінку та її зображення. Також ми щодня рахуємо, без жодного зв\'язку з вами чи вашою спробою: розпочаті спроби, етапи проходження (досягнуті запитання 1, 2, 6 і 12), завершені спроби, показані фінальні результати, обрані стилі титулу, використані кнопки поширення, перегляди публічних сторінок (боти попереднього перегляду посилань не враховуються), спроби, розпочаті зі спільного результату, і натискання кнопки консультації у звіті. Письмові відповіді надсилаються в Google Gemini, щоб оцінити їх за тими самими критеріями, що й варіанти, тому не вказуйте, будь ласка, справжніх імен людей, клієнтів чи компаній. Текст звіту складається з анонімного підсумку без відповідей та імені. Щоб запобігти зловживанням, нові облікові записи й неправильні коди рахуються за IP-адресою через код, що змінюється щодня; сама IP-адреса не зберігається, а ці лічильники видаляються через 24 години. Нічого з того, що ви зберегли, не видаляється автоматично: усе лишається, доки ви самі це не видалите. Кнопка «Видалити» одразу й назавжди прибирає спробу з усіма відповідями, звітом, фінальним результатом і публічною сторінкою. Якщо ви повідомляєте про незрозуміле питання, ми зберігаємо саме питання чи варіант, причину, вашу примітку, мову, режим тесту й дату. Якщо ви увійшли в акаунт, ми також зберігаємо ваше ім’я та зв’язок з акаунтом, щоб подякувати за виправлені помилки; на ваш запит видалимо і те, і те. Без входу відгук ні з ким не пов’язаний, тому знайти й видалити його пізніше ми не зможемо. Не вказуйте в примітці імен і контактів.', 'express'],
        ['Як довго зберігаю і до кого звертатися', `Запити зберігаються до 12 місяців, потім видаляються. Щоб запитати про свої дані або видалити їх, напишіть мені: <a href="mailto:${EMAIL}">${EMAIL}</a>.`],
      ],
    },
  },
};

const shell = (c, { title, desc, canonical, noindex, noScript, step, otherPath, body, script, alts, footerHome, originTrials }) => `<!doctype html>
<html lang="${c.lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
${(originTrials || []).map((t) => `  <meta http-equiv="origin-trial" content="${t}">\n`).join('')}  <title>${esc(title)} – ${esc(c.name)}</title>
  ${desc ? `<meta name="description" content="${esc(desc)}">` : ''}
  ${noindex ? '<meta name="robots" content="noindex">' : ''}
  ${canonical ? `<link rel="canonical" href="${SITE}${canonical}">` : ''}
  ${(alts || []).map((a) => `<link rel="alternate" hreflang="${a.l}" href="${SITE}${a.h}">`).join('\n  ')}
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/style.css">
</head>
<body>
  ${step ? `<header class="site"><div class="wrap"><a class="brand" href="${c.home}">${esc(c.name)}</a><nav><span class="muted">${esc(step)}</span></nav></div></header>` : siteHeader(c.lang, { otherPath: otherPath || '' })}
  <main class="wrap">
${body}
  </main>
  <footer class="site"><div class="wrap">${footerHome ? `<a href="${c.home}">${esc(c.backHome)}</a>` : `<a href="${c.pre}/privacy/">${esc(c.privacy)}</a> · <a href="${c.pre}/terms/">${esc(TERMS[c.lang].label)}</a>`}</div></footer>
  ${noScript ? '' : '<script src="/assets/site.js" defer></script>'}
${script || ''}
</body>
</html>
`;

function payPage(c) {
  const p = c.pay;
  const cfg = { next: `${c.pre}/book/`, err: p.err, mono: { url: 'https://base.monobank.ua/8RDvxE1Tcf8mXg', how: p.howMono }, revolut: { url: c.lang === 'uk' ? 'https://checkout.revolut.com/pay/63daaeb0-0ed8-4601-aabe-64d90680c78a' : 'https://checkout.revolut.com/pay/35c04074-9012-4a76-81c5-244414d5ae91', how: p.howRev } };
  return shell(c, {
    title: p.title, noindex: true, step: c.step[0],
    body: `    <h1 style="font-size:2rem">${esc(p.h1)}</h1>
    <p class="lead">${esc(p.lead)}</p>

    <form id="f" class="panel" autocomplete="off">
      <div class="choice" role="radiogroup" aria-label="${esc(p.aria)}">
        <label><input type="radio" name="m" value="mono" required> ${p.mono} <span class="note">${esc(p.monoNote)}</span></label>
        <label><input type="radio" name="m" value="revolut"> ${p.rev} <span class="note">${esc(p.revNote)}</span></label>
      </div>

      <div class="panel" id="details" hidden style="background:var(--accent-soft);margin:16px 0 0">
        <p style="margin:0 0 10px" id="how"></p>
        <a class="btn" id="paylink" href="#" target="_blank" rel="noopener noreferrer">${esc(p.open)}</a>
        <p class="note" id="personal" style="margin:10px 0 0">${p.personal}</p>
      </div>

      <p style="margin:18px 0 6px"><label for="tx"><strong>${esc(p.txLabel)}</strong> <span class="note">${esc(p.txNote)}</span></label></p>
      <input id="tx" type="text" maxlength="64" placeholder="${esc(p.txPh)}" required>
      <p class="note" id="err" role="alert" hidden></p>

      <p style="margin-top:18px"><button class="btn" type="submit" id="go">${esc(p.go)}</button></p>
      <p class="note">${TERMS[c.lang].payNote}</p>
      <p class="note">${esc(p.after)}</p>
    </form>`,
    script: `  <script>
    const CFG = ${JSON.stringify(cfg)};
    addEventListener('DOMContentLoaded', async () => {
      const f = document.getElementById('f'), err = document.getElementById('err'), go = document.getElementById('go');
      const post = (body) => fetch('/api/order', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json()).catch(() => ({}));
      const box = document.getElementById('details');
      f.querySelectorAll('input[name=m]').forEach((r) => r.addEventListener('change', () => {
        const m = CFG[r.value]; if (!m) return;
        document.getElementById('how').textContent = m.how;
        document.getElementById('paylink').href = m.url;
        document.getElementById('personal').hidden = r.value !== 'mono';
        box.hidden = false;
      }));
      let id = new URLSearchParams(location.search).get('o') || '';
      if (!id) { const r = await post({ a: 'start', t: window.__touch || {} }); id = r.id || ''; }
      // Turnstile (12 Dec 2026): a token before sending; usually invisible, a checkbox only when Cloudflare is unsure.
      // Previews use Cloudflare's always-pass test key. No token in 30 s: sent without one (the server decides).
      const TS_KEY = /\.pages\.dev$|^localhost$|^127\./.test(location.hostname) ? '1x00000000000000000000AA' : '0x4AAAAAAGr_ANWk8kXfxt7a';
      const token = () => new Promise((done) => {
        let over = false; const end = (t) => { if (!over) { over = true; done(t || ''); } };
        setTimeout(() => end(''), 30000);
        const run = () => { try { const box = document.getElementById('ts'); box.replaceChildren(); window.turnstile.render(box, { sitekey: TS_KEY, appearance: 'interaction-only', language: CFG.lang, callback: end, 'error-callback': () => end(''), 'timeout-callback': () => end('') }); } catch (x) { end(''); } };
        if (window.turnstile) return run();
        const s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true; s.onload = run; s.onerror = () => end(''); document.head.append(s);
      });
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const tx = document.getElementById('tx').value.trim();
        const m = f.m.value;
        if (!/^[\\w\\-:./ ]{4,64}$/.test(tx)) { err.hidden = false; err.textContent = CFG.err; return; }
        go.disabled = true;
        await post({ a: 'paid', id, m, tx });
        location.href = CFG.next + (id ? '?o=' + encodeURIComponent(id) : '');
      });
    });
  </script>`,
  });
}

function bookPage(c) {
  const b = c.book;
  const cfg = { cal: CALENDLY, done: `${c.pre}/done/` };
  return shell(c, {
    title: b.title, noindex: true, step: c.step[1],
    body: `    <h1 style="font-size:2rem">${esc(b.h1)}</h1>
    <p class="lead">${esc(b.lead)}</p>

    <div class="panel">
      <ol class="steps">
        <li>${esc(b.s1)}</li>
        <li>${esc(b.s2)} <code id="ref" class="refcode">–</code></li>
        <li>${esc(b.s3)}</li>
      </ol>
      <p><a class="btn" id="open" href="${CALENDLY}" target="_blank" rel="noopener noreferrer" data-ev="book_open">${esc(b.open)}</a></p>
      <p class="note">${esc(b.note)}</p>
      <div id="after" hidden style="margin-top:18px;padding-top:18px;border-top:1px solid var(--line)">
        <p style="margin:0 0 10px"><strong>${esc(b.booked)}</strong></p>
        <button class="btn" id="booked" type="button">${esc(b.bookedBtn)}</button>
      </div>
    </div>
    <p class="note">${esc(b.refLabel)}: <code class="refcode" id="ref2">–</code></p>`,
    script: `  <script>
    const CFG = ${JSON.stringify(cfg)};
    addEventListener('DOMContentLoaded', () => {
      const id = new URLSearchParams(location.search).get('o') || '';
      const ref = id ? id.slice(0, 8) : '–';
      document.getElementById('ref').textContent = ref; document.getElementById('ref2').textContent = ref;
      const open = document.getElementById('open');
      if (id) open.href = CFG.cal + '?utm_content=' + encodeURIComponent(ref);
      const post = (body) => fetch('/api/order', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {});
      let done = false;
      open.addEventListener('click', () => { document.getElementById('after').hidden = false; });
      document.getElementById('booked').addEventListener('click', async () => {
        if (done) return; done = true;
        await post({ a: 'booked', id });
        location.href = CFG.done + (id ? '?o=' + encodeURIComponent(id) : '');
      });
    });
  </script>`,
  });
}

const donePage = (c) => shell(c, {
  title: c.done.title, noindex: true, step: c.step[2],
  body: `    <h1 style="font-size:2rem">${esc(c.done.h1)}</h1>
    <p class="lead">${esc(c.done.lead)}</p>
    <p><a class="btn ghost" style="margin-left:0" href="${c.home}">${esc(c.done.back)}</a></p>`,
});

const privacyPage = (c) => shell(c, {
  title: c.priv.title, desc: c.priv.desc, canonical: `${c.pre}/privacy/`, footerHome: true,
  otherPath: c.lang === 'uk' ? '/privacy/' : '/uk/privacy/',
  alts: [{ l: 'en', h: '/privacy/' }, { l: 'uk', h: '/uk/privacy/' }, { l: 'x-default', h: '/privacy/' }],
  script: '<script src="/assets/consent.js" defer></script>',
  body: `    <h1 style="font-size:2rem">${esc(c.priv.h1)}</h1>
${c.priv.sections.map((s) => `
    <h2${s[2] ? ` id="${s[2]}"` : ''}>${esc(s[0])}</h2>
    <p>${s[1]}</p>`).join('\n')}
    <div id="consent-box" class="cc-box"></div>`,
});

const termsPage = (c) => { const t = TERMS[c.lang]; return shell(c, {
  title: t.title, desc: t.desc, canonical: `${c.pre}/terms/`, footerHome: true,
  otherPath: c.lang === 'uk' ? '/terms/' : '/uk/terms/',
  alts: [{ l: 'en', h: '/terms/' }, { l: 'uk', h: '/uk/terms/' }, { l: 'x-default', h: '/terms/' }],
  body: `    <h1 style="font-size:2rem">${esc(t.h1)}</h1>
    <p class="note">${esc(t.updated)}</p>
${t.sections.map((s) => `
    <h2>${esc(s[0])}</h2>
    <p>${s[1]}</p>`).join('\n')}`,
}); };

// WebMCP origin trial token for https://mykola.pp.ua (public by design, sits in the page HTML); expires 2027-03-30.
const WEBMCP_OT = 'AtDa/s1kRA3qx0sKVzR9WQLx4cvzbSiKoKCLUqJoWZR1sL7PqcVyD3YZOFTeYx+vSuCAaHzq+TP6GqDVTL9ZHgwAAABQeyJvcmlnaW4iOiJodHRwczovL215a29sYS5wYWdlcy5kZXY6NDQzIiwiZmVhdHVyZSI6IldlYk1DUCIsImV4cGlyeSI6MTgwNjM2NDgwMH0=';
// WebMCP (declarative): describes the form to browser agents. No toolautosubmit: an agent may fill it, a person sends it.
// The honeypot stays without a name so agents never treat it as a parameter.
const WEBMCP = {
  en: { tool: 'Ask Mykola Kalakutskyi for a consultation or an intro call about an IT project, delivery, team or career problem. The person reviews and sends the form.',
    name: 'Name of the person asking', contact: 'Email address or Telegram username (@name or t.me link) for the reply; required unless a LinkedIn profile is given',
    li: 'LinkedIn profile URL; required only if no email or Telegram is given', msg: 'The situation in up to 1000 characters: what is happening, what was tried, what result is needed' },
  uk: { tool: 'Попросити Миколу Калакуцького про консультацію або вступний дзвінок щодо ІТ-проєкту, поставки, команди чи карʼєри. Людина перевіряє й надсилає форму сама.',
    name: 'Імʼя людини, яка звертається', contact: 'Email або Telegram (@імʼя чи посилання t.me) для відповіді; обовʼязково, якщо не вказано LinkedIn',
    li: 'Посилання на профіль LinkedIn; обовʼязково лише без email чи Telegram', msg: 'Ситуація до 1000 символів: що відбувається, що вже пробували, який результат потрібен' },
};
const requestPage = (c) => { const r = REQ[c.lang], w = WEBMCP[c.lang]; return shell(c, {
  title: r.title, desc: r.metaDesc || r.lead, canonical: `${c.pre}/request/`, originTrials: [WEBMCP_OT],
  otherPath: c.lang === 'uk' ? '/request/' : '/uk/request/',
  alts: [{ l: 'en', h: '/request/' }, { l: 'uk', h: '/uk/request/' }, { l: 'x-default', h: '/request/' }],
  body: `    <h1 style="font-size:2rem">${esc(r.h1)}</h1>
    <p class="lead" id="rq-lead">${esc(r.lead)}</p>
    <form id="rq" class="panel" autocomplete="on" novalidate toolname="request_consultation" tooldescription="${esc(w.tool)}">
      <p style="margin:0 0 6px"><label for="n"><strong>${esc(r.name)}</strong></label></p>
      <input id="n" name="name" toolparamdescription="${esc(w.name)}" type="text" maxlength="80" autocomplete="name" required>
      <p style="margin:16px 0 6px"><label for="c"><strong>${esc(r.contact)}</strong></label></p>
      <input id="c" name="contact" toolparamdescription="${esc(w.contact)}" type="text" maxlength="120" autocomplete="email" placeholder="${esc(r.contactPh)}">
      <p style="margin:16px 0 6px"><label for="l"><strong>${esc(r.li)}</strong> <span class="muted">${esc(r.liOpt)}</span></label></p>
      <input id="l" name="linkedin" toolparamdescription="${esc(w.li)}" type="text" inputmode="url" maxlength="200" placeholder="${esc(r.liPh)}">
      <p style="margin:16px 0 6px"><label for="m"><strong>${esc(r.msg)}</strong></label></p>
      <textarea id="m" name="message" toolparamdescription="${esc(w.msg)}" rows="5" maxlength="1000" placeholder="${esc(r.msgPh)}" required></textarea>
      <p class="note" id="pf" hidden>${esc(r.prefillNote)}</p>
      <p class="note" id="err" role="alert" style="margin:8px 0 0;padding:8px 12px;border-left:4px solid #d64545;background:rgba(214,69,69,.1);font-weight:600" hidden></p>
      <div id="ts" style="margin-top:14px"></div>
      <p style="margin-top:18px"><button class="btn" type="submit" id="go">${esc(r.send)}</button></p>
      <p class="note">${r.note}</p>
    </form>
    <div style="position:absolute;left:-9999px" aria-hidden="true"><label>Website <input id="hp" type="text" tabindex="-1" autocomplete="off"></label></div>
    <div class="panel" id="nx" style="margin-top:18px"><h2 style="font-size:1.1rem">${esc(r.next)}</h2><ol class="steps">${r.nextList.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></div>
    <div id="ok" class="panel" hidden><h2>${esc(r.thanksH)}</h2><p>${esc(r.thanks)}</p></div>`,
  script: `  <script>
    const CFG = ${JSON.stringify({ lang: c.lang, errName: r.errName, errContact: r.errContact, errLi: r.errLi, errMsg: r.errMsg, errSend: r.errSend, send: r.send, sending: r.sending, pkg: PKG[c.lang], pkgLead: r.pkgLead, pkgMsg: r.pkgMsg })};
    // The page the person came from on this site (path and query only, e.g. /uk/?src=mdna_report&v=a): tells the owner which
    // button led to the request (first-touch source alone misses it: the report is rarely the first page of a visit).
    const from = () => { try { const u = new URL(document.referrer); return u.origin === location.origin ? (u.pathname + u.search).slice(0, 120) : ''; } catch (e) { return ''; } };
    addEventListener('DOMContentLoaded', () => {
      const f = document.getElementById('rq'), err = document.getElementById('err'), go = document.getElementById('go'), t0 = Date.now();
      // The error goes right under the field it is about, which gets focus (owner, 13 Dec 2026: on a phone a grey note by the
      // button looked like "nothing happens").
      const show = (m, el) => { f.querySelectorAll('[aria-invalid]').forEach((x) => x.removeAttribute('aria-invalid')); err.hidden = false; err.textContent = m; if (el) { el.after(err); el.setAttribute('aria-invalid', 'true'); el.focus(); } else { document.getElementById('ts').before(err); } err.scrollIntoView({ block: 'nearest' }); };
      // LinkedIn: a bare handle ("name", "@name", "in/name") becomes the profile link.
      const liUrl = (v) => { v = v.replace(/\\s+/g, ''); if (!v || /linkedin\\.com\\//i.test(v)) return v; const h = v.match(/^@?(?:in\\/)?([A-Za-z0-9_%.-]{3,100})\\/?$/); return h ? 'https://www.linkedin.com/in/' + h[1] : v; };
      // ?pkg=<id> from the Managerial DNA consult page: the lead and the message name the package and its price
      const pk = CFG.pkg[new URLSearchParams(location.search).get('pkg')], fillP = (t) => t.replace('{name}', () => pk.name).replace('{price}', () => pk.price);
      if (pk) { document.getElementById('rq-lead').textContent = fillP(CFG.pkgLead); if (!f.m.value) { f.m.value = fillP(CFG.pkgMsg); document.getElementById('pf').hidden = false; } }
      try { const q = sessionStorage.getItem('qz_result'); if (q && !f.m.value) { f.m.value = q.slice(0, 1000); document.getElementById('pf').hidden = false; } } catch (x) { /* ignore */ }
      // Turnstile (12 Dec 2026): a token before sending; usually invisible, a checkbox only when Cloudflare is unsure.
      // Previews use Cloudflare's always-pass test key. No token in 30 s: sent without one (the server decides).
      const TS_KEY = /\.pages\.dev$|^localhost$|^127\./.test(location.hostname) ? '1x00000000000000000000AA' : '0x4AAAAAAGr_ANWk8kXfxt7a';
      const token = () => new Promise((done) => {
        let over = false; const end = (t) => { if (!over) { over = true; done(t || ''); } };
        setTimeout(() => end(''), 30000);
        const run = () => { try { const box = document.getElementById('ts'); box.replaceChildren(); window.turnstile.render(box, { sitekey: TS_KEY, appearance: 'interaction-only', language: CFG.lang, callback: end, 'error-callback': () => end(''), 'timeout-callback': () => end('') }); } catch (x) { end(''); } };
        if (window.turnstile) return run();
        const s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true; s.onload = run; s.onerror = () => end(''); document.head.append(s);
      });
      f.addEventListener('submit', async (e) => {
        e.preventDefault(); err.hidden = true;
        const name = f.n.value.trim(), li = liUrl(f.l.value.trim()), msg = f.m.value.trim();
        if (li !== f.l.value.trim()) f.l.value = li;
        const contact = f.c.value.trim().replace(/\\s+/g, '');
        const mailOk = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(contact), tgOk = /^(@|(https?:\\/\\/)?t\\.me\\/)[A-Za-z0-9_]{4,32}$/i.test(contact);
        const liOk = /linkedin\\.com\\/\\S{2,}/i.test(li);
        if (name.length < 2) return show(CFG.errName, f.n);
        if (contact && !mailOk && !tgOk) return show(CFG.errContact, f.c);
        if (li && !liOk) return show(CFG.errLi, f.l);
        if (!mailOk && !tgOk && !liOk) return show(CFG.errContact, f.c);
        if (msg.length < 10) return show(CFG.errMsg, f.m);
        go.disabled = true; go.textContent = CFG.sending;
        let ok = false;
        try {
          const ts = await token();
          const r = await fetch('/api/request', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, li, contact, msg, hp: document.getElementById('hp').value, ms: Date.now() - t0, l: CFG.lang, t: window.__touch || {}, f: from(), s: window.__sid || '', dv: window.__dev || {}, qa: (() => { try { return localStorage.getItem('qa') || ''; } catch (e) { return ''; } })(), me: (() => { try { return localStorage.getItem('owner') === '1' ? 1 : 0; } catch (e) { return 0; } })(), cs: (() => { try { return localStorage.getItem('ga-consent') || ''; } catch (e) { return ''; } })(), ts }) });
          ok = r.ok && (await r.json()).ok === true;
        } catch (x) { ok = false; }
        if (ok) { try { sessionStorage.removeItem('qz_result'); } catch (x) { /* ignore */ } f.hidden = true; document.getElementById('nx').hidden = true; document.getElementById('ok').hidden = false; if (window.__send) window.__send('request_sent'); scrollTo(0, 0); }
        else { go.disabled = false; go.textContent = CFG.send; show(CFG.errSend); }
      });
    });
  </script>`,
}); };

// Site-wide account (owner, 3 Dec 2026): one sign-in (Google or Telegram) for every feature of the site. The page reads
// /api/auth/me and shows either the sign-in buttons or the linked providers with sign-out and delete.
const ACC = {
  en: {
    title: 'Your account & Managerial DNA', h1: 'Your Managerial DNA', lead: 'Your cumulative Managerial DNA profile across all completed assessments. Click any domain or past test to inspect the details.',
    google: 'Continue with Google', telegram: 'Continue with Telegram', privacy: 'We store a scrambled form of your Google or Telegram account id, your name and photo, and the Google email you signed in with, which only you see here. The DNA map and its link show only your name and results. See the <a href="/privacy/#account">privacy page</a>.',
    linkedIn: 'Google sign-in is blocked inside the LinkedIn app. Tap "..." and choose "Open in browser", or continue with Telegram.',
    signedWith: '✓ Signed in with {p}', addOther: 'You can also link {p}, to sign in with either one.', back: 'Continue where you were', toExpress: 'Open Managerial DNA', toSite: '← Back to site', link: 'Link {p}', nav: { dna: 'Managerial DNA', blog: 'Blog', tools: 'Tools' },
    out: 'Sign out', outAll: 'Sign out on all devices', del: 'Delete account', delAsk: 'Delete your account? This removes your sign-in. Results saved to it can then be opened only with their private resume links. To delete the results themselves, delete them in each tool first.',
    delYes: 'Yes, delete', cancel: 'Cancel', ok: 'Signed in.', failed: 'Sign-in did not finish. Please try again.', off: 'Sign-in is not available yet.', err: 'Something went wrong. Please try again.', done: 'Signed out.',
    loadingProfile: 'Loading your cumulative Managerial DNA profile...', profileErr: 'Could not load your Managerial DNA profile right now. Open Managerial DNA to view your attempts.',
    dnaEyebrow: 'CUMULATIVE MANAGERIAL DNA', emptyH: 'No completed assessments yet', emptyText: 'Complete your first Managerial DNA assessment to build your cumulative profile and radial map.', startFirst: 'Discover your Managerial DNA',
    genesH: 'Your strongest managerial genes', genesLead: 'Combined from all your completed assessments. Newer results carry more weight as you grow.',
    kpiDomains: 'Domains explored', kpiTests: 'Completed tests', kpiQuestions: 'Unique decisions', kpiStrong: 'Strong domains',
    certNamePh: 'Your name for the DNA card (optional)', certDownload: 'Download profile map', certPrivacy: 'The downloadable DNA card shows only your top strengths and exploration progress. Growth zones stay private.',
    strengthenCta: 'Strengthen profile', radarH: '18-Domain Managerial DNA Map', radarLead: 'The outer arcs show how many competencies of each domain are observed. Bright nodes are your strongest genes. Click a domain code to see its competencies and source tests.', radarAria: '18-domain Managerial DNA radial chart',
    unexplored: 'Not explored yet', mScore: 'Level', mConf: 'Confidence', mCov: 'Competencies', confirmedTag: 'Confirmed', inspUnits: 'Observed competencies', inspEmpty: 'No primary answers in this domain yet.', inspTests: 'Source assessments', moreTests: 'Show {n} more', trainDomain: 'Practice {d}',
    growthSummary: 'Growth zones (private, visible only to you)', growthNote: 'These zones are never shown on your shareable DNA card. Click any domain or the button below to launch a focused Custom assessment.',
    weakH: 'Domains to strengthen', unexpH: 'Unexplored domains', histH: 'Completed assessments ({n})', histLead: 'Each session keeps its original immutable report. Open any test below to inspect its exact answers and scores.',
    histStats: '{q}q · {d}d', openReport: 'Report →',
    certHints: { issued: 'Result card generated', published: 'Published public link (/r/{code}) — click to open', image: 'Shareable card image ready', private: 'Private report only (no public card)' },
    modes: { express10: 'Express', express: 'Optimal', standard: 'Standard', deep: 'Deep', custom: 'Custom', single: 'Single domain' },
    conf: { none: 'None', low: 'Low', medium: 'Medium', high: 'High' },
    bands: { extraordinary: 'Very strong', high: 'High', developing: '', starter: '', unproven: '', idle: 'Unexplored' },
    states: { extraordinary: 'Very strong', confirmed: 'High · Confirmed', strong: 'High', developing: 'Developing', weak: 'Starter', idle: 'Unexplored' },
    geneLevels: { extraordinary: 'Very strong', confirmed: 'Confirmed strength', observed: 'Standout edge', supporting: 'Supporting talent', peak: 'Personal peak', skill: 'Shown skill', explored: 'In focus', archetype: 'Archetype', sphere: 'Management domain' },
    geneSynonyms: {
      extraordinary: ['Very strong'],
      confirmed: ['Confirmed Strength', 'Proven Edge', 'Verified strength'],
      observed: ['Standout Edge', 'Strong Signal'],
      supporting: ['Supporting Talent', 'Hidden Asset', 'Valuable Instinct', 'Natural Ally'],
      peak: ['Personal Peak', 'Top Instinct', 'Leading Focus', 'Best Signal'],
    },
    unitLevels: { flawless: 'Very strong', brilliant: 'Very strong', high: 'High', strong: 'Strong', solid: 'Solid', growing: 'Growing', starter: 'Starter', early: 'Early', unproven: 'Unproven' },
  },
  uk: {
    title: 'Ваш акаунт і Менеджерська ДНК', h1: 'Ваша Менеджерська ДНК', lead: 'Ваш загальний профіль Менеджерської ДНК за всіма пройденими атестаціями. Натисніть на будь-який домен або тест, щоб побачити деталі.',
    google: 'Продовжити з Google', telegram: 'Продовжити з Telegram', privacy: 'Ми зберігаємо зашифрований відбиток ідентифікатора вашого облікового запису Google чи Telegram, ваше імʼя та фото, а також пошту Google, з якої ви увійшли; її бачите лише ви тут. Карта ДНК і посилання на неї показують лише імʼя та результати. Див. <a href="/uk/privacy/#account">сторінку конфіденційності</a>.',
    linkedIn: 'У застосунку LinkedIn вхід через Google заблоковано. Натисніть «...» і виберіть «Відкрити в браузері» або продовжте з Telegram.',
    signedWith: '✓ Увійшли через {p}', addOther: 'Можна також під\'єднати {p}, щоб входити будь-яким способом.', back: 'Повернутися, де ви були', toExpress: 'Відкрити Менеджерську ДНК', toSite: '← Повернутися на сайт', link: 'Підключити {p}', nav: { dna: 'Менеджерська ДНК', blog: 'Блог', tools: 'Інструменти' },
    out: 'Вийти', outAll: 'Вийти на всіх пристроях', del: 'Видалити акаунт', delAsk: 'Видалити акаунт? Це прибирає ваш вхід. Збережені в ньому результати можна буде відкрити лише за їхніми приватними посиланнями. Щоб видалити самі результати, спершу видаліть їх у кожному інструменті.',
    delYes: 'Так, видалити', cancel: 'Скасувати', ok: 'Ви увійшли.', failed: 'Вхід не завершено. Спробуйте ще раз.', off: 'Вхід поки недоступний.', err: 'Щось пішло не так. Спробуйте ще раз.', done: 'Ви вийшли.',
    loadingProfile: 'Завантажую ваш загальний профіль Менеджерської ДНК...', profileErr: 'Не вдалося завантажити профіль прямо зараз. Відкрийте Менеджерську ДНК, щоб переглянути ваші спроби.',
    dnaEyebrow: 'ЗАГАЛЬНИЙ ПРОФІЛЬ МЕНЕДЖЕРСЬКОЇ ДНК', emptyH: 'Ще немає завершених тестів', emptyText: 'Пройдіть першу перевірку Менеджерської ДНК, щоб зібрати ваш загальний профіль і радіальну карту.', startFirst: 'Дослідити Менеджерську ДНК',
    genesH: 'Ваші найсильніші управлінські гени', genesLead: 'Сформовано на основі всіх ваших пройдених тестів. Новіші результати мають більшу вагу, щоб відображати ваш ріст.',
    kpiDomains: 'Доменів досліджено', kpiTests: 'Пройдено тестів', kpiQuestions: 'Унікальних рішень', kpiStrong: 'Сильних доменів',
    certNamePh: 'Ваше імʼя для картки ДНК (необовʼязково)', certDownload: 'Завантажити карту профілю', certPrivacy: 'Картка ДНК показує лише ваші найсильніші гени та прогрес дослідження. Зони росту залишаються приватними.',
    strengthenCta: 'Підсилити профіль', radarH: 'Радіальна карта Менеджерської ДНК (18 доменів)', radarLead: 'Зовнішні дуги показують, скільки компетенцій кожного домену вже спостережено. Яскраві вузли: ваші найсильніші гени. Натисніть на код домену, щоб переглянути компетенції й вихідні тести.', radarAria: 'Радіальна діаграма Менеджерської ДНК по 18 доменах',
    unexplored: 'Ще не досліджено', mScore: 'Рівень', mConf: 'Впевненість', mCov: 'Компетенції', confirmedTag: 'Підтверджено', inspUnits: 'Виявлені компетенції', inspEmpty: 'У цьому домені ще немає основних відповідей.', inspTests: 'Тести, що сформували оцінку', moreTests: 'Показати ще {n}', trainDomain: 'Прокачати «{d}»',
    growthSummary: 'Зони розвитку (приватно, бачите лише ви)', growthNote: 'Ці зони ніколи не потрапляють у вашу публічну картку ДНК. Натисніть на будь-який домен або кнопку нижче, щоб запустити цільовий Кастомний тест.',
    weakH: 'Домени для підсилення', unexpH: 'Недосліджені домени', histH: 'Пройдені атестації ({n})', histLead: 'Кожна сесія зберігає свій оригінальний звіт. Відкрийте будь-який тест нижче, щоб переглянути деталі.',
    histStats: '{q}п · {d}д', openReport: 'Звіт →',
    certHints: { issued: 'Картку результату згенеровано', published: 'Опубліковано за посиланням (/r/{code}) — відкрити', image: 'Зображення картки збережено', private: 'Лише приватний звіт (без публічної картки)' },
    modes: { express10: 'Експрес', express: 'Оптимальний', standard: 'Стандарт', deep: 'Глибокий', custom: 'Кастомний', single: 'Один домен' },
    conf: { none: 'Немає', low: 'Низька', medium: 'Середня', high: 'Висока' },
    bands: { extraordinary: 'Дуже сильний', high: 'Високий', developing: '', starter: '', unproven: '', idle: 'Не досліджено' },
    states: { extraordinary: 'Дуже сильний', confirmed: 'Високий · Підтверджено', strong: 'Високий', developing: 'Середній', weak: 'Початковий', idle: 'Не досліджено' },
    geneLevels: { extraordinary: 'Дуже сильний', confirmed: 'Підтверджена сила', observed: 'Яскрава перевага', supporting: 'Підтримуючий талант', peak: 'Особистий пік', skill: 'Показана навичка', explored: 'У фокусі', archetype: 'Архетип', sphere: 'Сфера управління' },
    geneSynonyms: {
      extraordinary: ['Дуже сильний'],
      confirmed: ['Підтверджена сила', 'Доведена перевага', 'Перевірена сила'],
      observed: ['Яскрава перевага', 'Сильний сигнал'],
      supporting: ['Підтримуючий талант', 'Прихований актив', 'Цінний інстинкт', 'Природна опора'],
      peak: ['Особистий пік', 'Провідний інстинкт', 'Головний фокус', 'Найкращий сигнал'],
    },
    unitLevels: { flawless: 'Дуже сильний', brilliant: 'Дуже сильний', high: 'Високий', strong: 'Впевнений', solid: 'Надійний', growing: 'Розвивається', starter: 'Початковий', early: 'Базовий', unproven: 'Без опори' },
  },
};
const accountPage = (c) => { const a = ACC[c.lang]; return shell(c, {
  title: a.title, desc: a.lead, noindex: true, otherPath: c.lang === 'uk' ? '/account/' : '/uk/account/',
  body: `    <h1 style="font-size:2rem">${esc(a.h1)}</h1>
    <p class="lead">${esc(a.lead)}</p>
    <div id="acc" aria-live="polite"></div>`,
  script: `<script type="application/json" id="acc-cfg">${JSON.stringify({ lang: c.lang, pre: c.pre, t: a }).replace(/</g, '\\u003c')}</script>
  <script src="/assets/account.js" defer></script>`,
}); };

for (const k of ['en', 'uk']) {
  const c = L[k];
  for (const [dir, html] of [['privacy', privacyPage(c)], ['terms', termsPage(c)], ['request', requestPage(c)], ['account', accountPage(c)]]) {
    const d = join(ROOT, 'public', c.pre.replace(/^\//, ''), dir);
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, 'index.html'), html);
  }
}
console.log('flow: en + uk written');
