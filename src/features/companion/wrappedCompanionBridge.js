// Wrapped leases the *current* mounted Companion for its short entrance.
// No synthetic sprite, globals, or extra actor is needed. An unmounted
// controller cannot remove a newer controller (React StrictMode safe).
let owner;

export const WRAPPED_KICK_DURATION = 2000;
export const WRAPPED_KICK_CONTACT = 1200;

export function registerWrappedCompanion(prepare) {
  const controller = { prepare };
  owner = controller;
  return () => {
    if (owner === controller) owner = undefined;
  };
}

export function prepareWrappedCompanion() {
  return owner?.prepare() ?? null;
}
