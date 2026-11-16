import type { Activity, ActivityParticipant } from './types';

export function publicActivity(activity: Activity) {
  return {
    kind: activity.kind,
    title: activity.title,
    projectLabel: activity.projectLabel,
    place: activity.place,
    startsAt: activity.startsAt,
    status: activity.status,
    inviteOpen: activity.kind === 'capacitacion' && activity.status === 'abierta',
  };
}

export function publicRosterPerson(participant: ActivityParticipant) {
  return {
    id: participant.id,
    name: participant.name,
    organization: participant.organization || '',
    locality: participant.locality || '',
    state: participant.state,
  };
}

export function publicParticipant(participant: ActivityParticipant, includeToken = false) {
  return {
    name: participant.name,
    organization: participant.organization,
    state: participant.state,
    confirmedAt: participant.confirmedAt || null,
    geoStatus: participant.geoStatus || null,
    signedAt: participant.signedAt || null,
    hasSignature: Boolean(participant.signatureFile),
    confirmToken: includeToken ? participant.confirmToken : undefined,
  };
}
