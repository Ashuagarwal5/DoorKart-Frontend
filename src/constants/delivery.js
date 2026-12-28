/** Why a customer refused open-box goods at the door. The server accepts only these values. */
export const OPEN_BOX_REASONS = [
  { value: 'DAMAGED', label: 'Damaged' },
  { value: 'WRONG_ITEM', label: 'Wrong item' },
  { value: 'MISSING_PARTS', label: 'Parts missing' },
  { value: 'WRONG_QUANTITY', label: 'Wrong quantity' },
  { value: 'REFUSED', label: 'Did not want it' },
];
export const OPEN_BOX_REASON_LABEL = Object.fromEntries(OPEN_BOX_REASONS.map((reason) => [reason.value, reason.label]));

/** Why staff confirmed a delivery by phone instead of with the customer's code. */
export const ASSIST_REASON_LABEL = {
  CODE_NOT_USABLE: 'The code did not work or did not arrive',
  NO_INTERNET: 'No internet at the door',
  NO_ACCOUNT: 'The customer has no DoorKart account',
};
