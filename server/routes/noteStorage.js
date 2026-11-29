'use strict';

const express = require('express');
const { requireAuth } = require('../middleware/auth');
const quota = require('../lib/noteQuota');

// The caller's own Notes storage across all servers. Deliberately not tied to membership: data left
// behind on a server one has left or been removed from still counts, so it must stay deletable.
const router = express.Router();
router.use(requireAuth);

const usage = (userId) => ({ used: quota.usedBytes(userId), limit: quota.limitBytes(userId), channels: quota.breakdown(userId) });

router.get('/', (req, res) => res.json(usage(req.user.id)));

router.delete('/:channelId', (req, res) => {
  quota.purgeChannel(req.user.id, Number(req.params.channelId));
  res.json(usage(req.user.id));
});

module.exports = router;
