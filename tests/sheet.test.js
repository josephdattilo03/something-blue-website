// Offline check of the sheet rules: node tests/sheet.test.js
const assert = require('assert');
const parseSheet = require('../sheet.js');
const S = 'Date,Time,Venue,City,Tickets\n', L = 'Panel,Label,Text,Link\n';

let r = parseSheet(S + '2026-12-30,6pm,"Arlene\'s Grocery, LES",New York,https://t.example/x\n,,,,\n2026-10-10,,SoHo Live,New York,\n',
                   L + 'Contact,Bookings,a@b.co,mailto:a@b.co\r\nShows,,More dates soon,\n');
assert.deepStrictEqual(r.errors, undefined);
assert.strictEqual(r.content.shows[0].venue, "Arlene's Grocery, LES");
assert.deepStrictEqual(r.content.shows[1], { date:'2026-10-10', venue:'SoHo Live', city:'New York' });
assert.deepStrictEqual(r.content.showsFooter, [{ text:'More dates soon' }]);
assert.deepStrictEqual(r.content.listen, []);

r = parseSheet(S + '12/30/2026,6 PM,,New York,www.tix.com\n2026-02-30,,Venue,City,\n', L + 'Merch,,,ftp://x\n');
const all = r.errors.join('\n');
['row 2: Date', 'row 2: Time', 'row 2: Venue is empty', 'row 2: Tickets', 'row 3: Date', "Panel 'Merch'", 'Text is empty', 'Link must']
  .forEach(bit => assert(all.includes(bit), 'missing error: ' + bit));
assert(!r.content);

r = parseSheet('Day,Time,Venue,City,Tickets\n', L + 'Listen,,Hi,,oops\n');
assert(r.errors.some(e => e.includes('first row')));
assert(r.errors.some(e => e.includes('past the Link column')));
console.log('sheet rules: ok');
