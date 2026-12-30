/* Reads the band's Google Sheet (Shows + Links tabs) and checks every row.
   Strict: parseSheet returns { errors } if anything is wrong, and the site then
   keeps the copy in content.json instead of showing a half-right sheet. */
var parseSheet = (function(){
  var SHOWS_HEAD = ['Date', 'Time', 'Venue', 'City', 'Tickets'];
  var LINKS_HEAD = ['Panel', 'Label', 'Text', 'Link'];
  var PANELS = { 'Listen':'listen', 'Shows':'showsFooter', 'On Tape':'onTape', 'Contact':'contact' };
  var TIME = /^(1[0-2]|[1-9])(:[0-5]\d)?(am|pm)$/, HTTPS = /^https:\/\/\S+$/, LINK = /^(https:\/\/\S+|mailto:[^\s@]+@\S+)$/;

  function csv(text){
    var rows = [[]], cell = '', q = false;
    for (var i = 0; i < text.length; i++){
      var c = text[i];
      if (q){ if (c === '"' && text[i + 1] === '"'){ cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
      else if (c === '"') q = true;
      else if (c === ','){ rows[rows.length - 1].push(cell); cell = ''; }
      else if (c === '\n'){ rows[rows.length - 1].push(cell); cell = ''; rows.push([]); }
      else if (c !== '\r') cell += c;
    }
    rows[rows.length - 1].push(cell);
    return rows.map(function(r){ return r.map(function(c){ return c.trim(); }); });
  }
  function realDate(s){
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var p = s.split('-').map(Number), d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    return d.getUTCMonth() === p[1] - 1 && d.getUTCDate() === p[2];
  }
  function rows(text, tab, head, errors){
    var t = csv(text), first = t[0] || [];
    if (head.some(function(h, i){ return first[i] !== h; }) || first.slice(head.length).some(Boolean)){
      errors.push(tab + ': the first row must be exactly ' + head.join(', '));
      return [];
    }
    var out = [];
    t.slice(1).forEach(function(r, i){
      if (!r.some(Boolean)) return;
      var n = i + 2, o = {};
      if (r.slice(head.length).some(Boolean)) errors.push(tab + ' row ' + n + ': something is written past the ' + head[head.length - 1] + ' column');
      head.forEach(function(h, j){ o[h] = r[j] || ''; });
      out.push([n, o]);
    });
    return out;
  }
  function clean(o){ Object.keys(o).forEach(function(k){ if (!o[k]) delete o[k]; }); return o; }

  return function(showsCsv, linksCsv){
    var errors = [], out = { listen:[], showsFooter:[], onTape:[], contact:[], shows:[] };
    rows(showsCsv, 'Shows', SHOWS_HEAD, errors).forEach(function(x){
      var w = 'Shows row ' + x[0], r = x[1];
      if (!realDate(r.Date)) errors.push(w + ": Date '" + r.Date + "' must be a real date written YEAR-MONTH-DAY, like 2026-12-30");
      if (r.Time && !TIME.test(r.Time)) errors.push(w + ": Time '" + r.Time + "' must look like 6pm or 8:30pm");
      ['Venue', 'City'].forEach(function(c){ if (!r[c]) errors.push(w + ': ' + c + ' is empty'); });
      if (r.Tickets && !HTTPS.test(r.Tickets)) errors.push(w + ': Tickets must be a full link starting with https://');
      out.shows.push(clean({ date:r.Date, time:r.Time, venue:r.Venue, city:r.City, tickets:r.Tickets }));
    });
    rows(linksCsv, 'Links', LINKS_HEAD, errors).forEach(function(x){
      var w = 'Links row ' + x[0], r = x[1];
      if (!PANELS[r.Panel]) errors.push(w + ": Panel '" + r.Panel + "' must be one of " + Object.keys(PANELS).join(', '));
      if (!r.Text) errors.push(w + ': Text is empty');
      if (r.Link && !LINK.test(r.Link)) errors.push(w + ': Link must start with https:// or mailto:');
      if (PANELS[r.Panel]) out[PANELS[r.Panel]].push(clean({ label:r.Label, text:r.Text, link:r.Link }));
    });
    return errors.length ? { errors:errors } : { content:out };
  };
})();
if (typeof module !== 'undefined') module.exports = parseSheet;
