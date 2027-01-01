// Writes the public guides (public/guides/*.html) and public/sitemap.xml. Run: node dev/build-guides.mjs
// To add a guide, add it to GUIDES and run this again. Plain advice only: no invented statistics, names or quotes.
import fs from 'node:fs';
const SITE = 'https://thevirtualcircle.pages.dev', DAY = '2027-01-01';
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
// Body: '## heading', '- bullet', '> message to copy', anything else is a paragraph. **bold** works.
const GUIDES = [
  { slug: 'va-job-scams', title: 'How To Spot A Virtual Assistant Job Scam', desc: 'Eight warning signs of a fake virtual assistant job, what to ask before you accept, and what to do if you already paid or sent your ID.', body: `
Most fake VA jobs follow the same few patterns. Once you know them, you can usually tell within a minute or two.
## Eight warning signs
- **You have to pay to start.** Training fees, starter kits and "refundable deposits" are the clearest sign. A real client pays you.
- **They move you to Telegram or WhatsApp right away.** Leaving the job site makes them harder to report.
- **The pay doesn't match the work.** Very high pay for simple data entry, with no experience needed, is bait.
- **There is no real interview.** "You're hired!" after two messages is not good luck.
- **They ask for your ID, bank login or one-time codes early.** Nobody needs your password or a code sent to your phone, ever.
- **They want to pay in crypto, or ask you to top up an account.** Task jobs that pay you small amounts first, then ask you to deposit more, are a known trap.
- **They rush you.** "Only two slots left" is there to stop you from checking.
- **The company is hard to confirm.** The email address doesn't match the website, or the website has no real contact details.
One sign may have an innocent reason. Two or more together mean stop and check.
## Questions to ask before you say yes
- What is the company's full name and website?
- Who will I report to, and can we have a short video call?
- How and when will I be paid, and in which currency?
- Is there a written agreement?
Honest clients answer these easily. Scammers get annoyed, change the subject or disappear.
## If you already paid or sent your details
- Stop replying, but keep every message and receipt.
- Call your bank or e-wallet straight away and ask if the payment can be stopped.
- Change any password you shared, and turn on two-step sign-in.
- If you sent your ID, watch for accounts or loans opened in your name.
- Report it to the job site and to the cybercrime unit in your country.
Being fooled is not a failing. These people do this full time.` },
  { slug: 'start-as-a-va-no-experience', title: 'How To Start As A Virtual Assistant With No Experience', desc: 'A simple plan for becoming a virtual assistant with no experience: choose a service, make work samples, set a rate and find your first client.', body: `
You probably have more experience than you think. If you have answered customers, kept a schedule, organised files or run a page for a friend, you have already done VA work.
## Step 1: Pick one or two services
Clients look for someone who solves one problem. "I do everything" is hard to hire. Good places to start:
- Inbox and calendar management
- Customer support by email or chat
- Data entry and spreadsheets
- Social media scheduling
- Research and simple reports
## Step 2: Make two or three samples
No client yet? Make the work anyway. Clean up a messy spreadsheet, plan one week of posts for a made-up bakery, or write five polite replies to an upset customer. Label them as samples, and never present them as client work.
## Step 3: Write a short profile
Say who you help, what you do and which tools you know.
> I help small business owners stay on top of their inbox and calendar. I know Gmail, Google Calendar and Trello, and I'm available on weekday mornings, US Eastern time.
## Step 4: Set a starting rate
Work out the least you need to earn in a month, including internet, power and tax. Divide it by the hours you can really work. That is your floor. Don't go under it just to win a job.
## Step 5: Apply with care
Ten careful applications usually do better than a hundred copied ones. Mention something specific from the post, say how you would handle the first week, and attach one matching sample.
## Step 6: Stay safe
Never pay to get hired. If an offer feels too easy, scan it before you reply.` },
  { slug: 'client-update-template', title: 'Client Update Templates For Virtual Assistants', desc: 'Copy-and-paste update messages for virtual assistants: daily update, weekly summary, delay notice and asking for missing information.', body: `
Clients rarely worry about the work itself. They worry when they don't know what is happening. A short, regular update fixes that.
## The simple formula
Say what is **done**, what is **next**, and what is **stuck**. Keep it short enough to read on a phone.
## Daily update
> Hi Sam, here is today's update.
> Done: replied to 14 customer emails and booked Thursday's call.
> Next: finishing the October expense sheet tomorrow morning.
> Stuck: I need the receipt from the hotel. Could you send it when you can?
## Weekly summary
> Hi Sam, a quick look back at this week.
> Finished: inbox cleared each day, newsletter sent, 3 meetings booked.
> Moved to next week: updating the contact list.
> One suggestion: two customers asked about delivery times, so a line on the website could help.
## When something will be late
Say it early. Give the new time, and what you have done about it.
> Hi Sam, the report will be ready tomorrow at 10am instead of today. The sales file arrived late and I want to check the totals properly. Everything else is on time.
## When you need an answer
Ask one clear question, and say what you will do if you don't hear back.
> Hi Sam, should I book the 9am or the 2pm flight? If I don't hear back by 5pm, I'll hold the 2pm one because it can be cancelled.
## When to send it
Pick a time and keep to it. The same time every day builds more trust than a long message now and then.` },
  { slug: 'say-no-to-extra-work', title: 'How To Say No To Extra Work Without Losing The Client', desc: 'Polite messages virtual assistants can use when a client keeps adding tasks, asks for unpaid work or messages at all hours.', body: `
"Can you just quickly..." is how a 10-hour job becomes a 20-hour one. Most clients don't notice they are doing it. Your job is to make it visible, kindly.
## Offer a choice, not a refusal
> Happy to help with Instagram. It's outside our current plan, so I can either swap it for the weekly report or add 3 hours a week. Which would you like?
This works because the client still decides. They just see the cost.
## When everything is urgent
> I can finish two of these today. Which two matter most?
## When you are asked to work for free
> I'd love to work with you. I don't do unpaid trials, but I can do a small paid task first, so we can both see if it's a good fit.
## When messages arrive at all hours
> Thanks for this. I'm online 9pm to 5am Manila time, and I'll handle it first thing in my next shift.
Then do what you said. Replying at 2pm teaches people that 2pm is fine.
## Prevent it next time
- Write down the tasks and hours you agreed, even in a simple email.
- Track your time, so you have facts and not feelings.
- Talk about it the first time it happens. The fifth time is harder.
If a client gets angry at a polite, reasonable limit, that tells you something useful too.` },
  { slug: 'night-shift-tips', title: 'Night Shift Tips For Virtual Assistants', desc: 'Practical ways for virtual assistants to sleep better, stay alert and protect family time while working the night shift.', body: `
Working while your family sleeps is hard on your body and can be lonely. You can't remove all of it, but small habits help.
## Protect your sleep first
- Go to bed at the same time each day, including days off if you can.
- Make the room dark and cool. Thick curtains or an eye mask help a lot.
- Put your phone on silent, and tell your family which hours are your night.
- Stop coffee several hours before you plan to sleep.
## During your shift
- Keep the lights bright for the first half, then dim them near the end.
- Do work that needs focus early, and simple tasks in the last hours.
- Stand up and walk for a few minutes every hour.
- Eat a proper meal before you start, and lighter food during the night.
## Keep your people close
Choose one meal a day to share with your family, even if it is your dinner and their breakfast. Put it in your calendar like a client call.
## Ask for what you need
Some clients only need two or three hours of overlap. It is fine to ask.
> Would it work if I'm online for your mornings, and finish the rest in my daytime? You'd still have everything before you start.
## Know when to get help
If you can't sleep for weeks, feel low most days, or feel unsafe driving or working, please talk to a doctor. This guide is general advice and not medical care. If you are in crisis, call your local emergency number now.` },
  { slug: 'set-your-va-rate', title: 'How To Set Your Virtual Assistant Rate', desc: 'Work out a fair virtual assistant rate in four steps, with an example, plus what to say when a client asks for a discount or you need a raise.', body: `
Don't start with what others charge. Start with what you need, then check it against the work.
## Step 1: Add up your real costs
List your monthly living costs. Add internet, power, equipment, tax, health cover and a little for savings. Nobody pays these for you when you work for yourself.
## Step 2: Count the hours you can bill
If you work 40 hours a week, you won't bill all 40. Finding clients, invoices and learning take time too. Many people plan for 25 to 30.
## Step 3: Do the sum
Here is a made-up example. Say you need $900 a month and can bill 110 hours. 900 divided by 110 is about $8.20 an hour. That is your **floor**, not your price.
## Step 4: Go up from the floor
Charge more when the work needs special skills, has tight deadlines, is at night, or saves the client real money.
## Hourly or monthly?
- **Hourly** is fair when the work changes a lot.
- **Monthly** is calmer when tasks are steady. Write down how many hours it covers, and what happens if they need more.
## When they ask for a discount
Change the work, not the price.
> I can work within that budget. For that amount, I'd cover the inbox and leave out the weekly report. Would that suit you?
## When it is time for a raise
> I've enjoyed working together this year. I now also handle your invoices and customer chat, so from 1 March my rate will be $10 an hour. Happy to talk it through.
Give notice, name what has grown, and say the number clearly. Don't apologise for it.` },
];
const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
function render(src) {
  let out = '', list = [], quote = [];
  const flush = () => { if (list.length) out += `<ul>${list.map((x) => `<li>${x}</li>`).join('')}</ul>\n`; if (quote.length) out += `<blockquote>${quote.join('<br>')}</blockquote>\n`; list = []; quote = []; };
  for (const l of src.trim().split('\n')) {
    if (l.startsWith('- ')) { if (quote.length) flush(); list.push(inline(l.slice(2))); } else if (l.startsWith('> ')) { if (list.length) flush(); quote.push(inline(l.slice(2))); }
    else { flush(); out += l.startsWith('## ') ? `<h2>${inline(l.slice(3))}</h2>\n` : `<p>${inline(l)}</p>\n`; }
  }
  flush(); return out;
}
const base = fs.readFileSync('public/privacy.html', 'utf8').split('\n'), links = base.slice(1, 5).join('\n'); // icons, fonts and styles, same as every page
const page = ({ path, title, desc, type, ld, main }) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
${links}
<title>${esc(title)} | The Virtual Circle</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${SITE}${path}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${SITE}${path}"><meta property="og:type" content="${type}"><meta property="og:image" content="${SITE}/img/og-image.jpg"><meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script></head><body>
${main}
<script type="module">
import { shell, $, shareLink } from '/js/app.js';
if ($('#share')) $('#share').onclick = () => shareLink({ title: document.title, url: ${JSON.stringify(SITE + path)} });
await shell();
</script>
</body></html>
`;
const cta = '<div class="card glow guide-cta"><h2>Not Sure About A Job Offer?</h2><p>Paste it into our free Scam-Buster and see its warning signs. You don\'t need an account.</p><div class="row"><a class="btn" href="/scambuster">Check A Job Offer</a><a class="btn ghost" href="/join">Join The Circle Free</a></div></div>';
fs.mkdirSync('public/guides', { recursive: true });
const org = { '@type': 'Organization', name: 'The Virtual Circle', url: SITE + '/' };
GUIDES.forEach((g, i) => {
  const path = '/guides/' + g.slug, more = [1, 2, 3].map((n) => GUIDES[(i + n) % GUIDES.length]);
  fs.writeFileSync(`public${path}.html`, page({ path, title: g.title, desc: g.desc, type: 'article',
    ld: { '@context': 'https://schema.org', '@type': 'Article', headline: g.title, description: g.desc, datePublished: DAY, dateModified: DAY, author: org, publisher: org, image: SITE + '/img/og-image.jpg', mainEntityOfPage: SITE + path },
    main: `<main class="wrap page reading guide" style="max-width:860px"><p class="small"><a href="/guides/">All Guides</a></p><h1>${esc(g.title)}</h1>
${render(g.body)}<p><button class="btn ghost" id="share" type="button">Share This Guide</button></p>
${cta}
<h2>Keep Reading</h2><ul class="guide-more">${more.map((m) => `<li><a href="/guides/${m.slug}">${esc(m.title)}</a></li>`).join('')}</ul></main>` }));
});
fs.writeFileSync('public/guides/index.html', page({ path: '/guides/', title: 'Free Guides For Virtual Assistants', desc: 'Free, plain guides for virtual assistants: spotting job scams, starting with no experience, setting your rate, client messages and the night shift.', type: 'website',
  ld: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Free Guides For Virtual Assistants', url: SITE + '/guides/', publisher: org },
  main: `<main class="wrap page" style="max-width:1100px"><div class="page-head"><div><h1>Free Guides For VAs</h1><p class="muted">Short, practical help you can use on your next shift. No account needed.</p></div></div>
<div class="grid g2">${GUIDES.map((g) => `<a class="card guide-card" href="/guides/${g.slug}"><h2>${esc(g.title)}</h2><p class="muted">${esc(g.desc)}</p></a>`).join('\n')}</div>
<div style="margin-top:2rem">${cta}</div></main>` }));
const urls = ['/', '/join', '/scambuster', '/guides/', ...GUIDES.map((g) => '/guides/' + g.slug), '/squads', '/studio', '/wellness', '/privacy'];
fs.writeFileSync('public/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${SITE}${u}</loc></url>`).join('\n')}\n</urlset>\n`);
console.log(`${GUIDES.length} guides, ${urls.length} pages in the sitemap`);
