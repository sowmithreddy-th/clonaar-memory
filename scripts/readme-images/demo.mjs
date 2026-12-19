// The README's moving picture: Ravi's dad and friends tell their own assistants about themselves and
// the filter sorts every fact, then Ravi's assistant makes an everyday choice and gives advice from
// what worked for Sam and Lena, all from what the real @clonaar/tools code did (scene.mjs). Each frame is an
// HTML page drawn from the scene; finish.py joins the screenshots.

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const root = new URL('../../', import.meta.url);
const fontFile = (name) =>
  pathToFileURL(
    new URL(`website/node_modules/@fontsource-variable/inter/files/${name}`, root).pathname.replace(
      /^\/([A-Za-z]:)/,
      '$1',
    ),
  ).href;
const hero = readFileSync(new URL('website/src/assets/hero.svg', root), 'utf8');

export const STAGE = { width: 960, height: 600 };

const THEMES = {
  light: {
    ground: '#fbf8f5',
    panel: '#ffffff',
    ink: '#1b1b1d',
    muted: '#62656c',
    line: '#e8e1db',
    accent: '#b24a2f',
    green: '#2e8a57',
    greenBg: '#e3f3e9',
    redBg: '#f8e4dc',
    you: '#b24a2f',
    youInk: '#ffffff',
  },
  dark: {
    ground: '#17181b',
    panel: '#202125',
    ink: '#f2f2f4',
    muted: '#a4a6ad',
    line: '#33343a',
    accent: '#e0785a',
    green: '#6fcf97',
    greenBg: '#1d3527',
    redBg: '#3b231b',
    you: '#e0785a',
    youInk: '#17181b',
  },
};

const esc = (text) =>
  String(text).replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );

const logo = (size = 26) =>
  `<svg viewBox="0 0 32 32" fill="none" width="${size}" height="${size}"><path d="M4.34 2.5L27.66 2.5L20.16 10L11.84 10ZM29.5 4.34L29.5 27.66L22 20.16L22 11.84ZM27.66 29.5L4.34 29.5L11.84 22L20.16 22ZM2.5 27.66L2.5 4.34L10 11.84L10 20.16Z" fill="#C4553A" stroke="#C4553A" stroke-width="1.6" stroke-linejoin="round"/></svg>`;

function page(theme, body) {
  const t = THEMES[theme];
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: Inter; src: url("${fontFile('inter-latin-wght-normal.woff2')}") format("woff2"); font-weight: 100 900; }
html, body { margin: 0; width: ${STAGE.width}px; height: ${STAGE.height}px; overflow: hidden; }
body { background: ${t.ground}; color: ${t.ink}; font: 16px/1.45 Inter, system-ui, sans-serif; box-sizing: border-box; padding: 28px 36px; }
.top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 22px; }
.brand { display: flex; align-items: center; gap: 9px; font-weight: 700; font-size: 17px; }
.step { font-size: 15px; color: ${t.muted}; }
.step b { color: ${t.accent}; margin-right: 6px; }
h2 { margin: 0 0 18px; font-size: 26px; letter-spacing: -.015em; }
.cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
.card { background: ${t.panel}; border: 1px solid ${t.line}; border-radius: 14px; padding: 16px 16px 10px; min-height: 290px; }
.who { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; margin-bottom: 10px; }
.who b { font-size: 18px; }
.who span { font-size: 13px; color: ${t.muted}; }
.fact { padding: 9px 0; border-top: 1px solid ${t.line}; font-size: 15px; }
.fact:first-of-type { border-top: 0; }
.asked { display: block; font-size: 12.5px; color: ${t.muted}; margin-bottom: 2px; }
.pill { display: inline-block; margin-top: 4px; font-size: 12px; font-weight: 650; padding: 2px 9px; border-radius: 999px; }
.pill.shared { background: ${t.greenBg}; color: ${t.green}; }
.pill.private { background: ${t.redBg}; color: ${t.accent}; }
.pill.never { background: transparent; color: ${t.muted}; border: 1px dashed ${t.muted}; }
.fact.never .text { text-decoration: line-through; color: ${t.muted}; }
.foot { margin-top: 18px; font-size: 15px; color: ${t.muted}; }
.chat { background: ${t.panel}; border: 1px solid ${t.line}; border-radius: 16px; padding: 18px 22px; height: 470px; box-sizing: border-box; display: flex; flex-direction: column; gap: 14px; }
.chat-title { font-size: 14px; font-weight: 650; color: ${t.muted}; border-bottom: 1px solid ${t.line}; padding-bottom: 10px; }
.you { align-self: flex-end; max-width: 70%; background: ${t.you}; color: ${t.youInk}; padding: 10px 16px; border-radius: 16px 16px 4px 16px; font-size: 16px; }
.caret { display: inline-block; width: 2px; height: 1em; background: currentColor; vertical-align: -2px; margin-left: 1px; }
.tool { border: 1px solid ${t.line}; border-radius: 12px; padding: 10px 14px; font-size: 14px; }
.tool .head { display: flex; align-items: center; gap: 8px; font-weight: 600; }
.tool .head small { font-weight: 500; color: ${t.muted}; }
.tool ul { margin: 8px 0 2px; padding: 0; list-style: none; display: grid; grid-template-columns: 1fr 1fr; gap: 4px 18px; }
.tool li { display: flex; gap: 8px; align-items: baseline; }
.tool li::before { content: ''; width: 7px; height: 7px; border-radius: 50%; background: ${t.green}; flex-shrink: 0; transform: translateY(-1px); }
.tool li i { font-style: normal; color: ${t.muted}; }
.dots { display: inline-flex; gap: 4px; }
.dots span { width: 6px; height: 6px; border-radius: 50%; background: ${t.muted}; opacity: .35; }
.dots span.on { opacity: 1; }
.answer { max-width: 88%; font-size: 16px; line-height: 1.55; }
.end { height: 100%; display: flex; align-items: center; justify-content: space-between; padding: 0 40px; box-sizing: border-box; margin: -28px -36px; height: ${STAGE.height}px; }
.end h1 { white-space: nowrap; font-size: 38px; line-height: 1.1; letter-spacing: -.025em; margin: 18px 0 14px; }
.end p { font-size: 19px; color: ${t.muted}; margin: 0 0 22px; max-width: 520px; }
.end code { font: 600 17px Inter, sans-serif; color: ${t.accent}; }
.end .art { width: 250px; height: 250px; }
.end .art svg { width: 100%; height: 100%; }
.fade { opacity: 0; }
</style></head><body>${body}</body></html>`;
}

const STEPS = 3;
const top = (n, label) =>
  `<div class="top"><div class="brand">${logo(22)}<span>Clonaar Memory</span></div><div class="step"><b>${n} / ${STEPS}</b>${esc(label)}</div></div>`;

/** "Arun, Sam and Lena". */
const listNames = (names) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

const PILL = {
  shared: ['shared', 'Shared'],
  private: ['private', 'Private'],
  never_store: ['never', 'Not kept'],
};

function reasonWord(reasons) {
  const reason = reasons?.find((r) => r.kind === 'sensitive_category' || r.kind === 'kept_private');
  if (!reason) return '';
  return ` · ${reason.kind === 'kept_private' ? reason.note : reason.category.replaceAll('_', ' ')}`;
}

const factHtml = (_scene, text) => esc(text);

/** Scene 1: each person's facts, then the filter's placement for each. */
function sorting(theme, scene, shownFacts, shownPills) {
  let index = 0;
  const cards = scene.sharers
    .map((handle) => {
      const person = scene.people[handle];
      const facts = person.facts
        .map((text, i) => {
          const at = index++;
          if (at >= shownFacts)
            return `<div class="fact fade"><span class="text">${factHtml(scene, text)}</span></div>`;
          const result = scene.placed[handle][i];
          const placement = result.saved ? result.placement : 'never_store';
          const [cls, word] = PILL[placement];
          const why = scene.reasons[handle][i];
          const pill =
            at < shownPills
              ? `<br><span class="pill ${cls}">${word}${placement === 'private' ? esc(reasonWord(why)) : ''}</span>`
              : '';
          return `<div class="fact${at < shownPills && placement === 'never_store' ? ' never' : ''}"><span class="text">${factHtml(scene, text)}</span>${pill}</div>`;
        })
        .join('');
      return `<div class="card"><div class="who"><b>${esc(person.name)}</b><span>${esc(`tells ${person.via}`)}</span></div>${facts}</div>`;
    })
    .join('');
  const foot =
    shownPills === 0
      ? 'Each assistant calls save_memories as they talk.'
      : 'The filter sorts every fact before it is saved: anything sensitive or kept quiet stays private.';
  return page(
    theme,
    `${top(1, 'Everyone tells their own assistant')}<h2>Facts are sorted as they are saved</h2><div class="cards">${cards}</div><div class="foot">${foot}</div>`,
  );
}

/** Scenes 2 and 3: Ravi asks; his assistant looks the people in it up, then answers. */
function asking(theme, chat, step, stage) {
  const { typed = chat.question.length, lookup = 'none', dots = 0, answerWords = 0 } = stage;
  const question = chat.question.slice(0, typed);
  const caret = typed < chat.question.length ? '<span class="caret"></span>' : '';
  let tool = '';
  if (lookup === 'asking') {
    tool = `<div class="tool"><div class="head">${logo(16)}ask_about_people · ${esc(listNames(chat.names))} <span class="dots">${[0, 1, 2].map((i) => `<span class="${i < dots ? 'on' : ''}"></span>`).join('')}</span></div></div>`;
  } else if (lookup === 'done') {
    const read = chat.read
      .map((fact) => `<li><span>${esc(fact.text)} <i>· ${esc(fact.name)}</i></span></li>`)
      .join('');
    tool = `<div class="tool"><div class="head">${logo(16)}ask_about_people <small>· ${chat.read.length} shared ${chat.read.length === 1 ? 'fact bears' : 'facts bear'} on this</small></div><ul>${read}</ul></div>`;
  }
  const words = chat.answer.split(' ');
  const answer =
    answerWords > 0
      ? `<div class="answer">${esc(words.slice(0, answerWords).join(' '))}${answerWords < words.length ? '<span class="caret"></span>' : ''}</div>`
      : '';
  return page(
    theme,
    `${top(step, chat.label)}<div class="chat"><div class="chat-title">Ravi’s assistant</div>${typed > 0 ? `<div class="you">${esc(question)}${caret}</div>` : ''}${tool}${answer}</div>`,
  );
}

function ending(theme) {
  return page(
    theme,
    `<div class="end"><div><div class="brand" style="font-size:22px">${logo(30)}<span>Clonaar Memory</span></div><h1>Your AI knows you.<br>Now it can know your people.</h1><p>Open-source building blocks: a privacy filter and memory tools tested on real models.</p><code>github.com/sowmithreddy-th/clonaar-memory</code></div><div class="art">${hero}</div></div>`,
  );
}

/** Every frame of the demo, in order, with how long each is held, in milliseconds. */
export function demoFrames(theme, scene) {
  const frames = [];
  const hold = (html, ms) => frames.push({ html, ms });
  const facts = scene.sharers.reduce((n, h) => n + scene.people[h].facts.length, 0);

  for (let shown = 0; shown <= facts; shown++)
    hold(sorting(theme, scene, shown, 0), shown === facts ? 700 : 200);
  for (let pills = 1; pills <= facts; pills++) hold(sorting(theme, scene, facts, pills), 360);
  hold(sorting(theme, scene, facts, facts), 2400);

  scene.chats.forEach((chat, index) => {
    const step = index + 2;
    const q = chat.question.length;
    for (let typed = 0; typed <= q; typed += 4) hold(asking(theme, chat, step, { typed }), 40);
    hold(asking(theme, chat, step, { typed: q }), 500);
    for (let dots = 1; dots <= 5; dots++)
      hold(asking(theme, chat, step, { lookup: 'asking', dots: dots % 4 }), 240);
    hold(asking(theme, chat, step, { lookup: 'done' }), 2000);
    const words = chat.answer.split(' ').length;
    for (let n = 4; n < words; n += 4)
      hold(asking(theme, chat, step, { lookup: 'done', answerWords: n }), 80);
    hold(asking(theme, chat, step, { lookup: 'done', answerWords: words }), 4000);
  });

  hold(ending(theme), 3200);
  return frames;
}
