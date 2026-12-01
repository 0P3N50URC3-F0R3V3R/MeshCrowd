import test from 'node:test';
import assert from 'node:assert/strict';
import { staysInSiteFrame } from './siteLink.mjs';

const app = 'https://chat.example:8443';

test('Site pages of this server stay inside the frame', () => {
  assert.equal(staysInSiteFrame(`${app}/site/3/~tok/page.html`, app), true);
});
test('everything else leaves the frame', () => {
  assert.equal(staysInSiteFrame('https://other.example/site/3/', app), false);
  assert.equal(staysInSiteFrame('https://chat.example:9000/site/3/', app), false);
  assert.equal(staysInSiteFrame(`${app}/m/#open=dm:1`, app), false);
  assert.equal(staysInSiteFrame('mailto:a@b.c', app), false);
  assert.equal(staysInSiteFrame('not a url', app), false);
});
