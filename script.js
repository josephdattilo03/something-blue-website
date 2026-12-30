/* Something Blue — the stage.
   Words, shows and links live in content.json (edit that, not this).
   Photos and songs come from media.json, which a GitHub Action fills from the band's Google Drive folders. */
(function(){
  var VIVID = { home:'#1426E8', listen:'#FF5A2E', band:'#7A1FD6', videos:'#1FA31F', shows:'#F0258E', say:'#0F9D9A' };
  var DARK = { home:'#0A1150', listen:'#3E1A0E', band:'#221338', videos:'#0E2A16', shows:'#3A1424', say:'#0A2A2A' };
  var INK = { home:'#0A0F2E', listen:'#E0461C', band:'#7A1FD6', videos:'#178A17', shows:'#D41E7B', say:'#0B7F7C' };
  var TITLES = { listen:'listen', shows:'shows', videos:'on tape', say:'contact' };
  var ALT = 'Something Blue';

  /* ── content ─────────────────────────────────────────── */
  var C = { listen:[], shows:[], onTape:[], contact:[], fallbackPhotos:['assets/images/stage/room.jpg'] };
  var photos = [], photoAt = 0;   // urls, rotates on every panel open
  var songs = [], songAt = 0;     // {name, url}, rotates on every play
  var broken = false;

  function shuffle(a){ for (var i = a.length - 1; i > 0; i--){ var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  // Shows and links come live from the Google Sheet. If it can't be read or any row is wrong,
  // nothing from it is used and the copy in content.json stays on screen.
  function loadSheet(){
    var g = C.google || {}, base = 'https://docs.google.com/spreadsheets/d/' + g.contentSheetId + '/export?format=csv&gid=';
    function tab(gid){ return fetch(base + gid, { cache:'no-cache' }).then(function(r){ if (!r.ok) throw new Error('sheet ' + r.status); return r.text(); }); }
    if (!g.contentSheetId) return;
    return Promise.all([tab(g.showsTabGid), tab(g.linksTabGid)]).then(function(t){
      var res = parseSheet(t[0], t[1]);
      if (res.errors){ console.warn('Google Sheet has mistakes, so the site is using content.json instead:\n- ' + res.errors.join('\n- ')); return; }
      Object.keys(res.content).forEach(function(k){ C[k] = res.content[k]; });
    }).catch(function(e){ console.warn('Google Sheet could not be read, using content.json:', e); });
  }
  function getJSON(url){ return fetch(url, { cache:'no-cache' }).then(function(r){ if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); }); }

  // media.json is written by the "Sync from Google Drive" GitHub Action; never edit it by hand.
  var ready = Promise.all([
    getJSON('content.json').then(function(j){ C = j; return loadSheet(); }, function(e){ broken = true; console.error('content.json could not be read:', e); }),
    getJSON('media.json').catch(function(){ return {}; })
  ]).then(function(r){
    var m = r[1] || {};
    photos = shuffle(((m.photos && m.photos.length) ? m.photos.map(function(p){ return p.src; }) : (C.fallbackPhotos || [])).slice());
    songs = (m.songs || []).map(function(x){ return { name:x.name, url:x.src }; });
    songAt = Math.floor(Math.random() * Math.max(songs.length, 1));
  });

  function today(){
    var d = new Date(), pad = function(n){ return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function upcoming(){
    var iso = today();
    return (C.shows || []).filter(function(s){ return String(s.date) >= iso; })
      .sort(function(a, b){ return a.date < b.date ? -1 : 1; });
  }
  // Upcoming shows first (soonest on top), then past ones crossed out (latest on top).
  function showLines(){
    var iso = today();
    var past = (C.shows || []).filter(function(s){ return String(s.date) < iso; })
      .sort(function(a, b){ return a.date < b.date ? 1 : -1; });
    var out = upcoming().concat(past).map(function(s){
      var d = String(s.date).split('-'), done = String(s.date) < iso;
      var line = { label:d[2] + '.' + d[1] + (s.time ? ' · ' + s.time : '') + (s.tickets && !done ? ' · tickets' : ''),
                   text:[s.venue, s.city].filter(Boolean).join(', '), past:done };
      if (s.tickets && !done) line.link = s.tickets;
      return line;
    });
    return out.concat(C.showsFooter || []);
  }
  function linesFor(k){
    if (broken) return ['content.json has a typo, so nothing could load. See the HOW TO EDIT notes at the top of that file.'];
    return k === 'shows' ? showLines() : (k === 'listen' ? C.listen : k === 'videos' ? C.onTape : C.contact) || [];
  }
  // The ticket on the guitar counts upcoming shows.
  ready.then(function(){
    var n = broken ? 0 : upcoming().length;
    document.getElementById('showCount').textContent = n ? String(n) : 'TBA';
    document.getElementById('showCount').setAttribute('font-size', n ? '20' : '14');
    document.getElementById('showWord').textContent = n === 1 ? 'SHOW' : 'SHOWS';
    document.getElementById('gtrBtn').setAttribute('aria-label', 'Guitar: shows, ' + (n || 'no') + ' upcoming');
  });
  var SAFE = /^(https?:|mailto:)/i;   // content.json is edited by hand: never render javascript: links

  /* ── the stage (from the design) ─────────────────────── */
  var stage = document.getElementById('stage');
  var wrap = document.getElementById('wrap');
  var spot = document.getElementById('spot');
  var top = document.getElementById('top');
  var panel = document.getElementById('panel');
  var intro = document.getElementById('intro');
  var iris = document.getElementById('iris');
  var root = document.documentElement;
  var state = { open:null, dark:false, port:false, scale:1, go:false };
  var lastMove = 0;

  function colour(){
    var k = state.open || 'home';
    var c = state.dark ? DARK[k] : VIVID[k];
    root.style.setProperty('--bg', c);
    root.style.setProperty('--panel-ink', INK[k]);
    Array.prototype.forEach.call(document.querySelectorAll('.bgfill'), function(n){ n.setAttribute('fill', c); });
  }

  function layout(){
    var r = wrap.getBoundingClientRect();
    state.port = r.width / Math.max(r.height,1) < 1.05;
    var W = state.port ? 720 : 1280, H = state.port ? 1180 : 730;
    var s = Math.min(r.width / W, r.height / H) * 0.97;
    state.scale = s;
    stage.style.width = W + 'px';
    stage.style.height = H + 'px';
    stage.style.transform = 'translate(-50%,-50%) scale(' + s + ')';
    stage.classList.toggle('port', state.port);
    stage.classList.toggle('land', !state.port);
    var fly = document.getElementById('fly');
    var fy = state.port ? (H/2 - 153) : (H/2 - 161);
    fly.style.setProperty('--fy', fy + 'px');
    fly.style.setProperty('--fs', (Math.min(300, r.width*0.7) / s / 230).toFixed(3));
  }

  function open(k){
    state.open = k;
    document.getElementById('pTitle').textContent = TITLES[k];
    var img = document.getElementById('pImg');
    var src = photos.length ? photos[photoAt++ % photos.length] : '';
    img.parentNode.hidden = !src;
    img.src = src; img.alt = ALT;
    var photo = img.parentNode, fresh = photo.cloneNode(true);
    photo.parentNode.replaceChild(fresh, photo);
    var lines = document.getElementById('pLines');
    lines.innerHTML = '';
    linesFor(k).forEach(function(t){
      if (!t || typeof t !== 'object') t = { text:String(t) };
      var d = document.createElement('div'), box = d;
      if (t.past){ d.className = 'past'; d.setAttribute('aria-label', 'Played: ' + (t.label || '') + ' ' + (t.text || '')); }
      if (SAFE.test(t.link || '')){
        box = document.createElement('a');
        box.href = t.link;
        if (!/^mailto:/i.test(t.link)){ box.target = '_blank'; box.rel = 'noopener'; }
        d.appendChild(box);
      }
      var words = document.createElement('span');
      if (t.label){ var l = document.createElement('small'); l.textContent = t.label; words.appendChild(l); }
      words.appendChild(document.createTextNode(t.text || t.link || ''));
      box.appendChild(words);
      lines.appendChild(d);
    });
    panel.hidden = false;
    panel.style.animation = 'none'; void panel.offsetWidth; panel.style.animation = '';
    wrap.classList.add('dim');
    sync();
    document.getElementById('close').focus({ preventScroll:true });
  }
  function close(){
    var k = state.open;
    state.open = null;
    panel.hidden = true;
    wrap.classList.remove('dim');
    sync();
    var g = k && document.querySelector('.gear[data-k="' + k + '"]');
    if (g) g.focus({ preventScroll:true });
  }
  function sync(){
    colour();
    Array.prototype.forEach.call(document.querySelectorAll('.gear[data-k]'), function(g){ g.classList.toggle('on', g.dataset.k === state.open); });
    Array.prototype.forEach.call(document.querySelectorAll('#nav button'), function(b){ b.setAttribute('aria-current', b.dataset.k === state.open ? 'true' : 'false'); });
    wrap.classList.toggle('dark', state.dark);
    Array.prototype.forEach.call(document.querySelectorAll('.beam'), function(b){ b.style.opacity = state.dark ? 1 : .55; });
  }

  function look(px, py){
    var r = wrap.getBoundingClientRect();
    var nx = Math.max(-1, Math.min(1, ((px - r.left) / r.width - 0.5) * 2));
    var ny = Math.max(-1, Math.min(1, ((py - r.top) / r.height - 0.25) * 2));
    iris.setAttribute('transform', 'translate(' + (nx*32).toFixed(1) + ' ' + (ny*12).toFixed(1) + ')');
    var a = (-10 + nx*14).toFixed(1), b = (10 + nx*14).toFixed(1);
    ['bL1','bL2'].forEach(function(id){ document.getElementById(id).style.transform = 'rotate(' + a + 'deg)'; });
    ['bR1','bR2'].forEach(function(id){ document.getElementById(id).style.transform = 'rotate(' + b + 'deg)'; });
    var rad = 260 * Math.max(.55, state.scale * 1.4);
    spot.style.background = 'radial-gradient(circle at ' + (px - r.left).toFixed(0) + 'px ' + (py - r.top).toFixed(0) + 'px, rgba(255,255,255,.08) 0px, rgba(0,0,0,0) ' + (rad*0.55).toFixed(0) + 'px, rgba(3,5,24,.86) ' + rad.toFixed(0) + 'px)';
  }
  window.addEventListener('pointermove', function(e){ lastMove = Date.now(); look(e.clientX, e.clientY); }, { passive:true });
  window.addEventListener('pointerdown', function(e){ lastMove = Date.now(); look(e.clientX, e.clientY); }, { passive:true });

  var t0 = Date.now();
  setInterval(function(){
    if (Date.now() - lastMove < 3000) return;
    var r = wrap.getBoundingClientRect(), t = (Date.now() - t0) / 1000;
    look(r.left + r.width * (0.5 + 0.35 * Math.sin(t * 0.6)), r.top + r.height * (0.5 + 0.2 * Math.sin(t * 0.9)));
  }, 60);

  function blink(){
    var c = document.getElementById('lidCover'), o = document.getElementById('lidOpen'), s = document.getElementById('lidShut');
    c.setAttribute('visibility','visible'); s.setAttribute('visibility','visible'); o.setAttribute('visibility','hidden');
    setTimeout(function(){ c.setAttribute('visibility','hidden'); s.setAttribute('visibility','hidden'); o.setAttribute('visibility','visible'); }, 160);
  }
  setInterval(blink, 4200);

  Array.prototype.forEach.call(document.querySelectorAll('.gear[data-k], #nav button'), function(b){
    b.addEventListener('click', function(){ ready.then(function(){ open(b.dataset.k); }); });
  });

  /* ── the drum kit: plays the next song from the Drive folder ── */
  var AC = null, groove = null, loading = false;
  var kit = document.getElementById('kitBtn');
  var cap = document.getElementById('teasecap');
  var audio = new Audio();          // streamed: the browser fetches only the part it plays, not the whole WAV
  audio.crossOrigin = 'anonymous';  // lets the analyser read the audio for the beat flashes
  audio.preload = 'none';
  var meter = null;

  // Random start, never in the last 30% (and at least 45s before the end).
  function startPoint(dur){
    if (!isFinite(dur) || dur <= 0) return 0;
    return Math.random() * Math.max(0, Math.min(dur * 0.7, dur - 45));
  }

  function playGroove(){
    if (groove){ groove.stop(); return; }
    if (loading) return;
    if (state.dark){ state.dark = false; sync(); return; }   // showtime with no music (no songs yet): second click ends it
    state.played = true;
    state.dark = true; sync();   // showtime starts on the click; the music joins once it has loaded
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
    if (!meter){
      var gain = AC.createGain(), an = AC.createAnalyser();
      an.fftSize = 512; an.smoothingTimeConstant = .2;
      AC.createMediaElementSource(audio).connect(gain); gain.connect(an); an.connect(AC.destination);
      meter = { gain:gain, an:an };
    }
    loading = true;
    kit.classList.add('playing');   // feedback while it buffers
    // play() must be called inside the tap itself or phones block it, so only wait if the song list isn't in yet.
    (songs.length ? Promise.resolve() : ready).then(function(){
      if (!songs.length) throw new Error('no songs yet (media.json is empty until the Drive sync runs)');
      var song = songs[songAt++ % songs.length];
      meter.gain.gain.cancelScheduledValues(AC.currentTime);
      meter.gain.gain.setValueAtTime(0, AC.currentTime);   // silent until start() fades in
      audio.onloadedmetadata = function(){ audio.currentTime = startPoint(audio.duration); };
      audio.src = song.url;
      return audio.play().then(function(){ return song; });
    }).then(function(song){ loading = false; start(song); })
      .catch(function(e){ loading = false; kit.classList.remove('playing'); console.error('Drum kit:', e); });
  }

  function start(song){
    var an = meter.an, gain = meter.gain;
    gain.gain.cancelScheduledValues(AC.currentTime);
    gain.gain.setValueAtTime(0, AC.currentTime);
    gain.gain.linearRampToValueAtTime(1, AC.currentTime + 1.2);   // fade in, since we land mid-song
    var bins = new Uint8Array(an.frequencyBinCount), avg = 0, last = 0, raf = 0, timers = [];
    var beams = document.querySelectorAll('.beam');
    function flash(){ kit.classList.add('thump'); Array.prototype.forEach.call(beams, function(b){ b.classList.add('flash'); });
      setTimeout(function(){ kit.classList.remove('thump'); Array.prototype.forEach.call(beams, function(b){ b.classList.remove('flash'); }); }, 90); }
    function tick(){
      an.getByteFrequencyData(bins);
      var e = 0; for (var i=1;i<8;i++) e += bins[i]; e /= 7;
      var now = performance.now();
      if (e > 120 && e > avg * 1.18 && now - last > 160){ flash(); last = now; }
      avg = avg * .9 + e * .1;
      raf = requestAnimationFrame(tick);
    }
    cap.textContent = song.name;
    timers.push(setTimeout(function(){ blink(); cap.classList.add('show'); }, 1200));
    timers.push(setTimeout(function(){ cap.classList.remove('show'); }, 5200));
    timers.push(setTimeout(function(){ if (groove) groove.stop(); }, 5000 + Math.random() * 3000));   // a 5-8 second taste, then fade out
    kit.classList.add('playing');
    state.dark = true; sync();   // music on: the stage goes to showtime
    function stop(fade){
      cancelAnimationFrame(raf); kit.classList.remove('playing','thump');
      state.dark = false; sync();
      timers.forEach(clearTimeout); cap.classList.remove('show');
      if (fade){ gain.gain.setTargetAtTime(0, AC.currentTime, .12); setTimeout(function(){ if (!groove && !loading) audio.pause(); }, 600); }   // skip the pause if a new clip already started
      groove = null;
    }
    audio.onended = function(){ if (groove) stop(false); };
    raf = requestAnimationFrame(tick);
    groove = { stop:function(){ stop(true); } };
  }
  kit.addEventListener('click', playGroove);
  setInterval(function(){ if (!state.go || state.played || groove || state.open) return; kit.classList.add('tease'); setTimeout(function(){ kit.classList.remove('tease'); }, 1300); }, 4200);
  document.getElementById('close').addEventListener('click', close);
  // Clicking the (blurred) stage while a panel is open just closes it, instead of also pressing whatever gear was under the click.
  wrap.addEventListener('click', function(e){ if (state.open){ e.stopPropagation(); close(); } }, true);
  document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && state.open) close(); });
  document.getElementById('eyeBtn').addEventListener('click', blink);

  function begin(){
    if (state.go) return;
    state.go = true;
    intro.classList.add('out');
    stage.classList.add('go');
    setTimeout(function(){ top.classList.add('show'); }, 2600);
    setTimeout(function(){ intro.remove(); }, 900);
  }
  intro.addEventListener('click', begin);

  Array.prototype.forEach.call(document.querySelectorAll('.gear[data-cx]'), function(g){ var l = g.querySelector('.lab'); if (l) l.style.left = g.dataset.cx + 'px'; });
  window.addEventListener('resize', layout);
  layout(); sync();
  var r0 = wrap.getBoundingClientRect();
  look(r0.left + r0.width/2, r0.top + r0.height/2);
  setTimeout(begin, 2000);
})();
