// Values the Balance Week team can change without touching the rest of the code.

// "Need help?" contacts (F15). Check every number before the campaign.
// The student health service entry must be filled in with the partner (open question Q4).
export const HELP_CONTACTS = [
  {
    name: '3114 – National suicide prevention line',
    detail: 'Free, 24/7, confidential. For you or for someone you are worried about.',
    phone: '3114',
  },
  {
    name: '15 – SAMU (medical emergency)',
    detail: 'If someone is in immediate danger.',
    phone: '15',
  },
  {
    name: '112 – European emergency number',
    detail: 'Works from any phone, in any EU country.',
    phone: '112',
  },
  {
    name: 'Student health service',
    detail: 'Contact details to be added by the Balance Week team with the partner.',
    phone: null,
  },
];

// Number of completed check-ins before suggestions unlock (F5).
export const OBSERVATION_DAYS = 14;

// How many days in the past a check-in can still be edited (F2).
export const EDITABLE_DAYS = 3;
