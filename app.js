const app = document.getElementById('app');
const toastEl = document.getElementById('toast');

const state = {
  token: localStorage.getItem('ala.token') || '',
  user: null,
  exams: [],
  vapidPublic: null,
  pendingCode:
    (location.pathname.match(/\/e\/([A-Za-z0-9]+)/) || [])[1] ||
    new URLSearchParams(location.search).get('e') ||
    '',
  authTab: 'register',
  quiz: null,
  result: null,
  installPrompt: null,
  adminPin: sessionStorage.getItem('ala.adminpin') || '',
  admin: null,
  lastPublished: null,
  busy: false,
};

const SB_URL = 'https://llnvmgvynnlrqmapyddk.supabase.co';
const APP_URL = 'https://nabdalshashamedia-droid.github.io/ala-alkhas/';
const ON_SUPABASE = /supabase\.co$/.test(location.hostname);
const RPC_URL = SB_URL + '/rest/v1/rpc/';
const ANON_KEY = 'sb_publishable_sc5iTdrIwzqTzB5HfNeIZg_dLq32n6U';

/* ---------------- helpers ---------------- */

function toast(message, ms = 2600) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => {
    toastEl.hidden = true;
  }, ms);
}

function rpcCall(name, params) {
  return fetch(RPC_URL + name, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: ANON_KEY },
    body: JSON.stringify(params),
  }).then(async (res) => {
    let data = {};
    try {
      data = await res.json();
    } catch {
      data = {};
    }
    if (!res.ok) {
      const message = (data && (data.message || data.error)) || 'حصلت مشكلة، جرب تاني';
      const err = new Error(message);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    if (data && data.error) {
      const err = new Error(data.error);
      err.status = data.error === 'unauthorized' ? 401 : 400;
      err.data = data;
      throw err;
    }
    return data;
  });
}

async function api(path, body) {
  const payload = body || {};
  if (path === 'register') {
    return rpcCall('api_register', { p_name: payload.name, p_age: Number(payload.age) || null, p_pin: payload.pin });
  }
  if (path === 'login') {
    return rpcCall('api_login', { p_name: payload.name, p_pin: payload.pin });
  }
  if (path === 'me') {
    return rpcCall('api_me', { p_token: state.token });
  }
  if (path === 'exam') {
    return rpcCall('api_exam', { p_token: state.token, p_code: payload.code });
  }
  if (path === 'submit') {
    return rpcCall('api_submit', { p_token: state.token, p_code: payload.code, p_answers: payload.answers });
  }
  if (path === 'admin') {
    return rpcCall('api_admin', {
      p_pin: payload.pin,
      p_op: payload.op,
      p_payload: {
        code: payload.code,
        newPin: payload.newPin,
        title: payload.title,
        count: payload.count,
      },
    });
  }
  if (path === 'config') return { vapidPublic: null };
  if (path === 'push') return { ok: false };
  throw new Error('unknown call');
}

const esc = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const money = (n) => Number(n || 0).toLocaleString('en-US');

function render(html) {
  app.innerHTML = html;
  window.scrollTo({ top: 0 });
}

function setBusy(button, on, label) {
  if (!button) return;
  if (on) {
    button.dataset.label = button.innerHTML;
    button.innerHTML = '<span class="spin"></span>';
    button.disabled = true;
  } else {
    button.innerHTML = label || button.dataset.label || button.innerHTML;
    button.disabled = false;
  }
}

function brandBlock(sub) {
  return `
    <div class="brand">
      <img src="./icon.svg" alt="" />
      <div>
        <h1>على الخاص</h1>
        <div class="sub">${esc(sub || 'امتحانات مش بتتفتح غير لما نقول')}</div>
      </div>
    </div>`;
}

/* ---------------- auth ---------------- */

function viewAuth() {
  const tab = state.authTab;
  render(`
    <div class="hero">
      <img class="sigil" src="./icon.svg" alt="على الخاص" />
      <h2>على الخاص</h2>
      <p>امتحانات رعب بتوصل في وقتها. مفيش امتحان بيتفتح لوحده.</p>
    </div>
    ${installCard()}
    <div class="card mt">
      <div class="tabs">
        <button data-tab="register" class="${tab === 'register' ? 'on' : ''}">حساب جديد</button>
        <button data-tab="login" class="${tab === 'login' ? 'on' : ''}">دخول</button>
      </div>
      <form id="auth-form">
        <div class="field"><label for="name">اسمك</label><input id="name" name="name" type="text" autocomplete="name" placeholder="اكتب اسمك" /></div>
        ${
          tab === 'register'
            ? `<div class="field"><label for="age">سنك</label><input id="age" name="age" type="number" inputmode="numeric" min="5" max="100" placeholder="مثال: 17" /></div>`
            : ''
        }
        <div class="field"><label for="pin">٤ أرقام سر</label><input id="pin" name="pin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="••••" /></div>
        <button class="btn btn-primary" type="submit">${tab === 'register' ? 'اعمل حساب' : 'ادخل'}</button>
        <div class="error" id="auth-error"></div>
      </form>
      <p class="hint">الرصيد اللي جوه البرنامج ده حساب جوه اللعبة بس، مش فلوس حقيقية.</p>
    </div>
    <div class="footer"><a href="./?admin=1">لوحة التحكم</a></div>
  `);

  bindInstall();
  app.querySelectorAll('[data-tab]').forEach((button) => {
    button.addEventListener('click', () => {
      state.authTab = button.dataset.tab;
      viewAuth();
    });
  });

  const form = document.getElementById('auth-form');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button[type=submit]');
    const errorEl = document.getElementById('auth-error');
    errorEl.textContent = '';
    const payload = {
      name: form.name.value.trim(),
      pin: form.pin.value.trim(),
    };
    if (tab === 'register') payload.age = form.age.value.trim();
    setBusy(button, true);
    try {
      const data = await api(tab === 'register' ? 'register' : 'login', payload);
      state.token = data.token;
      localStorage.setItem('ala.token', data.token);
      state.user = data.user;
      await afterAuth();
    } catch (err) {
      errorEl.textContent = err.message;
      setBusy(button, false);
    }
  });
}

async function afterAuth() {
  if (state.pendingCode) {
    const code = state.pendingCode;
    state.pendingCode = '';
    history.replaceState({}, '', '/');
    await startExam(code);
    return;
  }
  await loadMe();
  viewHome();
}

/* ---------------- home ---------------- */

async function loadMe() {
  const data = await api('me');
  state.user = data.user;
  state.exams = data.exams;
  state.vapidPublic = data.vapidPublic;
}

function isStandalone() {
  return (
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true
  );
}

function installCard() {
  if (isStandalone()) return '';
  return `
    <div class="card install" id="install-card">
      <div class="install-icon"><img src="./icon.svg" alt="" /></div>
      <div class="install-body">
        <b>ثبّت البرنامج على تليفونك</b>
        <small>يفتح من على الشاشة زي أي تطبيق، ويشتغل من غير نت.</small>
        <button class="install-help" id="install-help">إزاي أثبّت؟</button>
      </div>
      <button class="btn btn-gold btn-small" id="install-btn">تثبيت</button>
    </div>`;
}

function installSheet() {
  render(`
    <div class="sheet-back" id="sheet-back"></div>
    <div class="sheet">
      <div class="sheet-handle"></div>
      <h3>تثبيت البرنامج على الشاشة</h3>
      <div class="step"><span class="n">١</span><div><b>اضغط زرار «تثبيت»</b><small>لو ظهرلك زرار تثبيت فوق، اضغطه وخلاص.</small></div></div>
      <div class="step"><span class="n">٢</span><div><b>لو مظهرش، افتح قائمة المتصفح</b><small>دوس على الثلاث نقط ⋮ فوق على اليمين.</small></div></div>
      <div class="step"><span class="n">٣</span><div><b>اختار «إضافة إلى الشاشة الرئيسية»</b><small>أو «تثبيت التطبيق» لو ظاهرة.</small></div></div>
      <div class="step"><span class="n">٤</span><div><b>اضغط «إضافة»</b><small>الأيقونة هتنزل مع تطبيقاتك، وتفتح البرنامج على طول.</small></div></div>
      <button class="btn btn-primary mt" id="sheet-close">تمام</button>
    </div>
  `);
  const close = () => {
    state.view = 'home';
    viewHome();
  };
  document.getElementById('sheet-close').addEventListener('click', close);
  document.getElementById('sheet-back').addEventListener('click', close);
}

function bindInstall() {
  const help = document.getElementById('install-help');
  if (help) help.addEventListener('click', () => installSheet());
  const button = document.getElementById('install-btn');
  if (!button) return;
  button.addEventListener('click', async () => {
    if (state.installPrompt) {
      state.installPrompt.prompt();
      const choice = await state.installPrompt.userChoice;
      state.installPrompt = null;
      if (choice && choice.outcome === 'accepted') {
        toast('اتثبت. هتلاقي الأيقونة على الشاشة.');
        viewHome();
        return;
      }
    }
    installSheet();
  });
}

function viewHome() {
  const open = state.exams.filter((exam) => exam.status === 'open');
  const done = state.exams.filter((exam) => exam.status !== 'open' && exam.myScore !== null);
  const user = state.user;

  render(`
    ${brandBlock()}
    ${installCard()}
    <div class="card balance">
      <div class="who">${esc(user.name)}</div>
      <p class="label">رصيدك</p>
      <div class="amount"><b>${money(user.balance)}</b><span>جنيه</span></div>
    </div>

    <div class="section-label">الامتحانات المفتوحة</div>
    ${
      open.length
        ? open
            .map(
              (exam, index) => `
        <div class="exam">
          <div class="num">${index + 1}</div>
          <div class="body">
            <b>${esc(exam.title)}</b>
            <small>${exam.count} سؤال</small>
          </div>
          <div class="go">
            ${
              exam.myScore === null
                ? `<button class="btn btn-primary btn-small" data-start="${exam.code}">ابدأ</button>`
                : `<span class="score-chip">${exam.myScore}/${exam.myTotal}</span>`
            }
          </div>
        </div>`,
            )
            .join('')
        : `<div class="locked"><b>مفيش امتحان مفتوح دلوقتي</b>أول ما امتحان جديد ينزل، هيوصلك إشعار على تليفونك.</div>`
    }

    ${
      done.length
        ? `<div class="section-label">امتحانات خلصتها</div>
        ${done
          .map(
            (exam) => `
          <div class="exam closed">
            <div class="num">✓</div>
            <div class="body"><b>${esc(exam.title)}</b><small>خلصته</small></div>
            <span class="score-chip">${exam.myScore}/${exam.myTotal}</span>
          </div>`,
          )
          .join('')}`
        : ''
    }

    ${
      ON_SUPABASE
        ? ''
        : `<div class="card mt" id="notify-card">
             <h3>الإشعارات</h3>
             <p class="hint" style="margin-top:0">شغّل الإشعارات عشان تعرف أول ما امتحان جديد ينزل.</p>
             <button class="btn btn-ghost mt" id="notify-btn">شغّل الإشعارات</button>
           </div>`
    }

    <div class="footer"><a href="./?admin=1">لوحة التحكم</a></div>
  `);

  app.querySelectorAll('[data-start]').forEach((button) => {
    button.addEventListener('click', () => startExam(button.dataset.start));
  });

  bindInstall();
  const notifyButton = document.getElementById('notify-btn');
  if (notifyButton) {
    notifyButton.addEventListener('click', () => enableNotifications(notifyButton));
    if (Notification.permission === 'granted' && window.__subscribed) {
      notifyButton.textContent = 'الإشعارات شغالة';
      notifyButton.disabled = true;
    }
  }
}

/* ---------------- notifications ---------------- */

function urlB64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

async function enableNotifications(button) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    toast('المتصفح ده مش بيدعم الإشعارات. ثبّت البرنامج على الشاشة الأول.');
    return;
  }
  try {
    setBusy(button, true);
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      toast('من غير موافقة على الإشعارات مش هينفع نبعتلك.');
      setBusy(button, false, 'شغّل الإشعارات');
      return;
    }
    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      const config = await api('config');
      if (!config.vapidPublic) throw new Error('الإشعارات مش متظبطة على السيرفر لسه');
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlB64ToUint8Array(config.vapidPublic),
      });
    }
    await api('push', { subscription: subscription.toJSON() });
    window.__subscribed = true;
    setBusy(button, false, 'الإشعارات شغالة');
    button.disabled = true;
    toast('تمام. أول ما امتحان ينزل هتلاقي إشعار.');
  } catch (err) {
    setBusy(button, false, 'شغّل الإشعارات');
    toast(err.message || 'مش قادر أشغّل الإشعارات');
  }
}

/* ---------------- quiz ---------------- */

async function startExam(code) {
  render(`<div class="card center"><span class="spin"></span><p class="hint">بنجهز الامتحان...</p></div>`);
  try {
    const exam = await api('exam', { code });
    state.quiz = { code: exam.code, title: exam.title, questions: exam.questions, index: 0, answers: [] };
    viewQuiz();
  } catch (err) {
    if (err.status === 409 && err.data && err.data.status === 'done') {
      toast('انت خلصت الامتحان ده قبل كده');
      await loadMe();
      viewHome();
      return;
    }
    toast(err.message);
    await loadMe();
    viewHome();
  }
}

function viewQuiz() {
  const quiz = state.quiz;
  const question = quiz.questions[quiz.index];
  const chosen = quiz.answers[quiz.index];
  const total = quiz.questions.length;
  const percent = ((quiz.index + 1) / total) * 100;

  render(`
    ${brandBlock(quiz.title)}
    <div class="quiz-top">
      <span>سؤال ${quiz.index + 1} من ${total}</span>
      <span>${esc(quiz.title)}</span>
    </div>
    <div class="progress"><i style="width:${percent}%"></i></div>
    <div class="q-card">
      <p class="q-text">${esc(question.q)}</p>
      ${question.options
        .map(
          (option, index) => `
        <button class="option ${chosen === index ? 'on' : ''}" data-pick="${index}">
          <span class="dot"></span><span>${esc(option)}</span>
        </button>`,
        )
        .join('')}
    </div>
    <div class="quiz-actions">
      ${quiz.index > 0 ? `<button class="btn btn-ghost" id="prev">السابق</button>` : ''}
      <button class="btn btn-primary" id="next" ${chosen === undefined ? 'disabled' : ''}>
        ${quiz.index === total - 1 ? 'خلّص الامتحان' : 'التالي'}
      </button>
    </div>
  `);

  app.querySelectorAll('[data-pick]').forEach((button) => {
    button.addEventListener('click', () => {
      quiz.answers[quiz.index] = Number(button.dataset.pick);
      viewQuiz();
    });
  });

  const prev = document.getElementById('prev');
  if (prev) {
    prev.addEventListener('click', () => {
      quiz.index = Math.max(0, quiz.index - 1);
      viewQuiz();
    });
  }

  document.getElementById('next').addEventListener('click', async (event) => {
    if (quiz.answers[quiz.index] === undefined) return;
    if (quiz.index < quiz.questions.length - 1) {
      quiz.index += 1;
      viewQuiz();
      return;
    }
    setBusy(event.currentTarget, true);
    try {
      const result = await api('submit', { code: quiz.code, answers: quiz.answers });
      state.result = { ...result, title: quiz.title };
      state.user.balance = result.balance;
      viewResult();
    } catch (err) {
      toast(err.message);
      setBusy(event.currentTarget, false);
    }
  });
}

/* ---------------- result ---------------- */

function viewResult() {
  const result = state.result;
  const percent = Math.round((result.score / result.total) * 100);
  let verdict = 'لسه فيه حاجات مستخبية.';
  if (result.full) verdict = 'انت عشت الرعب كله. مفيش حاجة عدت عليك.';
  else if (percent >= 75) verdict = 'قربت قوي. فضلك حاجات بسيطة.';
  else if (percent >= 40) verdict = 'نص الرعب.';

  render(`
    ${brandBlock(result.title)}
    <div class="card">
      <div class="result-hero">
        <div class="score-big">${result.score}<small>/${result.total}</small></div>
        <div class="verdict">${verdict}</div>
      </div>
      ${
        result.full
          ? `<div class="win">
              <div class="plus">+1000 جنيه</div>
              <div class="total">رصيدك دلوقتي <b>${money(result.balance)}</b> جنيه</div>
            </div>`
          : `<p class="hint center">الدرجة النهائية بتزوّد ١٠٠٠ جنيه على رصيدك.</p>`
      }
    </div>

    ${
      result.review && result.review.length
        ? `<div class="section-label">الإجابات</div>
          <div class="card review">
            ${result.review
              .map(
                (row) => `
              <div class="row">
                <div class="q">${esc(row.q)}</div>
                <div class="a ${row.ok ? 'right' : 'wrong'}">
                  ${row.ok ? '✓ إجابتك: ' + esc(row.options[row.chosen] || '—') : '✕ إجابتك: ' + esc(row.options[row.chosen] || '—')}
                </div>
                ${row.ok ? '' : `<div class="a">الصح: ${esc(row.options[row.correct])}</div>`}
              </div>`,
              )
              .join('')}
          </div>`
        : ''
    }

    <button class="btn btn-primary mt" id="back-home">رجوع للرئيسية</button>
  `);

  document.getElementById('back-home').addEventListener('click', async () => {
    await loadMe();
    viewHome();
  });
}

/* ---------------- admin ---------------- */

function viewAdminGate() {
  render(`
    ${brandBlock('لوحة التحكم')}
    <div class="card">
      <h3>ادخل الرقم السري</h3>
      <form id="gate">
        <div class="field"><input id="pin" type="password" inputmode="numeric" maxlength="4" placeholder="••••" /></div>
        <button class="btn btn-primary" type="submit">دخول</button>
        <div class="error" id="gate-error"></div>
      </form>
      <p class="hint">من هنا بتنزّل الامتحانات وبتشوف درجات الناس.</p>
    </div>
    <div class="footer"><a href="./">رجوع</a></div>
  `);

  const form = document.getElementById('gate');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button');
    const pin = document.getElementById('pin').value.trim();
    setBusy(button, true);
    try {
      const data = await api('admin', { pin, op: 'overview' });
      state.adminPin = pin;
      sessionStorage.setItem('ala.adminpin', pin);
      state.admin = data;
      viewAdmin();
    } catch (err) {
      document.getElementById('gate-error').textContent = err.message;
      setBusy(button, false);
    }
  });
}

async function loadAdmin() {
  state.admin = await api('admin', { pin: state.adminPin, op: 'overview' });
}

function viewAdmin() {
  const data = state.admin;
  const totalUsers = data.users.length;
  const totalExams = data.exams.length;
  const openExams = data.exams.filter((exam) => exam.status === 'open').length;

  render(`
    ${brandBlock('لوحة التحكم')}
    <div class="stat-row">
      <div class="stat"><b>${totalUsers}</b><span>مسجلين</span></div>
      <div class="stat"><b>${totalExams}</b><span>امتحانات (${openExams} مفتوح)</span></div>
    </div>

    <div class="card mt">
      <h3>امتحان جديد</h3>
      <p class="hint" style="margin-top:0">٢٠ سؤال رعب عشوائي. أول ما تنزّله بيتبعت إشعار لكل اللي مسجلين.</p>
      <button class="btn btn-gold mt" id="publish">نزّل امتحان جديد</button>
      ${
        state.lastPublished
          ? `<div class="link-box">${esc(state.lastPublished.url)}</div>
             <div class="row-2 mt">
               <button class="btn btn-ghost btn-small" id="copy-new">انسخ اللينك</button>
               <a class="btn btn-ghost btn-small" href="https://wa.me/?text=${encodeURIComponent('امتحان الرعب الجديد نزل على «على الخاص». افتح اللينك: ' + state.lastPublished.url)}" target="_blank" rel="noopener">ابعته واتساب</a>
             </div>
             <p class="hint">${esc(state.lastPublished.title)} — ${state.lastPublished.count} سؤال</p>`
          : ''
      }
    </div>

    <div class="section-label">الامتحانات</div>
    ${
      data.exams.length
        ? data.exams
            .map(
              (exam) => `
        <div class="card">
          <div class="person" style="border:0;padding:0 0 8px">
            <div><b>${esc(exam.title)}</b><small>${exam.code}</small></div>
            <span class="badge ${exam.status === 'open' ? '' : 'off'}">${exam.status === 'open' ? 'مفتوح' : 'مقفول'}</span>
          </div>
          <div class="link-box">${esc(APP_URL + '?e=' + exam.code)}</div>
          <div class="row-2 mt">
            <button class="btn btn-ghost btn-small" data-copy="${exam.code}">انسخ اللينك</button>
            <button class="btn btn-ghost btn-small" data-toggle="${exam.code}" data-status="${exam.status}">${exam.status === 'open' ? 'اقفل الامتحان' : 'افتح الامتحان'}</button>
          </div>
          <div class="mt">
            ${
              exam.subs.length
                ? exam.subs
                    .map(
                      (sub) => `<div class="person"><div>${esc(sub.name)}<small>${esc(sub.age)} سنة</small></div><span class="bal">${sub.score}/${sub.total}</span></div>`,
                    )
                    .join('')
                : '<p class="hint">محدش حل الامتحان ده لسه.</p>'
            }
          </div>
        </div>`,
            )
            .join('')
        : '<div class="locked"><b>مفيش امتحانات</b>نزّل أول امتحان من فوق.</div>'
    }

    <div class="section-label">المسجلين</div>
    <div class="card">
      ${
        data.users.length
          ? data.users
              .map(
                (user) => `<div class="person"><div>${esc(user.name)}<small>${esc(user.age)} سنة</small></div><span class="bal">${money(user.balance)} جنيه</span></div>`,
              )
              .join('')
          : '<p class="hint">محدش سجل لسه.</p>'
      }
    </div>

    <div class="card mt">
      <h3>غيّر الرقم السري</h3>
      <div class="field"><input id="new-pin" type="password" inputmode="numeric" maxlength="4" placeholder="٤ أرقام جديدة" /></div>
      <button class="btn btn-ghost" id="save-pin">احفظ</button>
    </div>

    <div class="footer"><a href="./">رجوع للبرنامج</a></div>
  `);

  document.getElementById('publish').addEventListener('click', async (event) => {
    setBusy(event.currentTarget, true);
    try {
      const exam = await api('admin', { pin: state.adminPin, op: 'publish' });
      state.lastPublished = exam;
      await loadAdmin();
      viewAdmin();
      toast('الامتحان نزل');
    } catch (err) {
      toast(err.message);
      setBusy(event.currentTarget, false);
    }
  });

  const copyNew = document.getElementById('copy-new');
  if (copyNew) copyNew.addEventListener('click', () => copyText(state.lastPublished.url));

  app.querySelectorAll('[data-copy]').forEach((button) => {
    button.addEventListener('click', () => copyText(`${APP_URL}?e=${button.dataset.copy}`));
  });

  app.querySelectorAll('[data-toggle]').forEach((button) => {
    button.addEventListener('click', async () => {
      const op = button.dataset.status === 'open' ? 'close' : 'reopen';
      await api('admin', { pin: state.adminPin, op, code: button.dataset.toggle });
      await loadAdmin();
      viewAdmin();
    });
  });

  document.getElementById('save-pin').addEventListener('click', async (event) => {
    const newPin = document.getElementById('new-pin').value.trim();
    try {
      await api('admin', { pin: state.adminPin, op: 'setpin', newPin });
      state.adminPin = newPin;
      sessionStorage.setItem('ala.adminpin', newPin);
      toast('الرقم السري اتغير');
    } catch (err) {
      toast(err.message);
    }
  });
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('اتنسخ');
  } catch {
    toast(text);
  }
}

/* ---------------- boot ---------------- */

async function boot() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    state.installPrompt = event;
    const button = document.getElementById('install-btn');
    if (button) button.textContent = 'تثبيت';
  });
  window.addEventListener('appinstalled', () => {
    state.installPrompt = null;
    toast('اتثبت. هتلاقي الأيقونة على الشاشة.');
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  const wantsAdmin = location.pathname === '/admin' || /(\?|&)admin=1/.test(location.search) || location.hash === '#admin';
  if (wantsAdmin) {
    if (state.adminPin) {
      try {
        await loadAdmin();
        viewAdmin();
        return;
      } catch {
        state.adminPin = '';
        sessionStorage.removeItem('ala.adminpin');
      }
    }
    viewAdminGate();
    return;
  }

  if (!state.token) {
    viewAuth();
    return;
  }

  try {
    await loadMe();
    if (state.pendingCode) {
      const code = state.pendingCode;
      state.pendingCode = '';
      history.replaceState({}, '', '/');
      await startExam(code);
      return;
    }
    viewHome();
  } catch (err) {
    if (err.status === 401) {
      localStorage.removeItem('ala.token');
      state.token = '';
      viewAuth();
      return;
    }
    render(`<div class="card center"><p class="hint">مش قادر أوصل للسيرفر.</p><button class="btn btn-primary mt" onclick="location.reload()">جرب تاني</button></div>`);
  }
}

boot();
