import { api } from '../../js/api.js';
import { icons } from '../../js/icons.js';
import { t } from '../../js/i18n.js';
import { notificationPrefFor, setNotificationPref } from '../../js/state.js';
import { actionSheet } from '../components/bottomSheet.js';
import { handleError } from './errors.js';

export async function pickChannelLevel(channelId, title) {
  const current = notificationPrefFor('channel', channelId);
  const level = await actionSheet({ title, items: [['all', 'm.levelAll'], ['mentions', 'm.levelMentions'], ['mute', 'm.levelMute']]
    .map(([id, key]) => ({ id, label: t(key), icon: id === current ? icons.check(20) : '' })) });
  if (!level) return;
  try { await api.setNotificationPref('channel', channelId, level); setNotificationPref('channel', channelId, level); } catch (err) { handleError(err); }
}
