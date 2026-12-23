// ----- Mobile nav toggle -----
const navToggle = document.getElementById('navToggle');
const navLinks = document.getElementById('navLinks');
navToggle.addEventListener('click', () => navLinks.classList.toggle('open'));
navLinks.querySelectorAll('a').forEach(a => a.addEventListener('click', () => navLinks.classList.remove('open')));

// ----- Hero image carousel -----
(function(){
  const slides = document.querySelectorAll('.hero-slide');
  const dots = document.querySelectorAll('.hero-dot');
  let index = 0;
  let timer;

  function show(i){
    slides[index].classList.remove('active');
    dots[index].classList.remove('active');
    index = (i + slides.length) % slides.length;
    slides[index].classList.add('active');
    dots[index].classList.add('active');
  }
  function next(){ show(index + 1); }
  function prev(){ show(index - 1); }
  function restart(){
    clearInterval(timer);
    timer = setInterval(next, 6000);
  }

  document.getElementById('heroNext').addEventListener('click', () => { next(); restart(); });
  document.getElementById('heroPrev').addEventListener('click', () => { prev(); restart(); });
  dots.forEach((dot, i) => dot.addEventListener('click', () => { show(i); restart(); }));

  restart();
})();

// ----- Scroll reveal animation -----
(function(){
  const items = document.querySelectorAll('.reveal');
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if(entry.isIntersecting){
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15 });
  items.forEach(el => observer.observe(el));
})();

// ----- Countdown to next first Saturday of the month -----
function nextFirstSaturday(){
  const now = new Date();
  let d = new Date(now.getFullYear(), now.getMonth(), 1, 9, 0, 0); // 9am event start
  while(d.getDay() !== 6){ d.setDate(d.getDate() + 1); }
  if(d <= now){
    d = new Date(now.getFullYear(), now.getMonth() + 1, 1, 9, 0, 0);
    while(d.getDay() !== 6){ d.setDate(d.getDate() + 1); }
  }
  return d;
}
const target = nextFirstSaturday();
const els = {
  days: document.getElementById('cd-days'),
  hours: document.getElementById('cd-hours'),
  mins: document.getElementById('cd-mins'),
  secs: document.getElementById('cd-secs')
};
function pad(n){return String(n).padStart(2,'0');}
function tick(){
  const diff = Math.max(0, target - new Date());
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  els.days.textContent = pad(days);
  els.hours.textContent = pad(hours);
  els.mins.textContent = pad(mins);
  els.secs.textContent = pad(secs);
}
tick();
setInterval(tick, 1000);

// ----- Testimony / Leadership carousels -----
function setupCarousel(trackId){
  const track = document.getElementById(trackId);
  let index = 0;
  function go(dir){
    index = (index + dir + track.children.length) % track.children.length;
    track.style.transform = `translateX(-${index * 100}%)`;
  }
  document.querySelectorAll(`[data-target="${trackId}"]`).forEach(btn => {
    btn.addEventListener('click', () => go(parseInt(btn.dataset.dir, 10)));
  });
}
setupCarousel('testimonyTrack');
setupCarousel('leaderTrack');

// ----- FAQ accordion -----
document.querySelectorAll('.faq-item').forEach(item => {
  const btn = item.querySelector('.faq-q');
  const answer = item.querySelector('.faq-a');
  btn.addEventListener('click', () => {
    const isOpen = item.classList.contains('open');
    document.querySelectorAll('.faq-item.open').forEach(el => {
      el.classList.remove('open');
      el.querySelector('.faq-a').style.maxHeight = null;
    });
    if(!isOpen){
      item.classList.add('open');
      answer.style.maxHeight = answer.scrollHeight + 'px';
    }
  });
});

// ----- Prayer request form -----
const prayerForm = document.getElementById('prayerForm');
const prayerStatus = document.getElementById('prayerStatus');
prayerForm.addEventListener('submit', async e => {
  e.preventDefault();
  const data = {
    name: prayerForm.name.value,
    email: prayerForm.email.value,
    topic: prayerForm.topic.value,
    message: prayerForm.message.value
  };
  prayerStatus.textContent = 'Sending...';
  try{
    const res = await fetch('/api/prayer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    const result = await res.json();
    if(res.ok){
      prayerStatus.textContent = result.message || 'Thank you! We received your request.';
      prayerForm.reset();
    } else {
      prayerStatus.textContent = result.error || 'Something went wrong. Please try again.';
    }
  } catch {
    prayerStatus.textContent = 'Network error. Please try again later.';
  }
});

// ----- Newsletter / reminder subscribe form -----
const subscribeForm = document.getElementById('subscribeForm');
const subscribeStatus = document.getElementById('subscribeStatus');
subscribeForm.addEventListener('submit', async e => {
  e.preventDefault();
  const email = subscribeForm.email.value;
  subscribeStatus.textContent = 'Subscribing...';
  try{
    const res = await fetch('/api/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });
    const result = await res.json();
    if(res.ok){
      subscribeStatus.textContent = result.message || 'Subscribed!';
      subscribeForm.reset();
    } else {
      subscribeStatus.textContent = result.error || 'Something went wrong. Please try again.';
    }
  } catch {
    subscribeStatus.textContent = 'Network error. Please try again later.';
  }
});
