// Auth entry state is per-history-entry rather than per-component. Restoring a
// form after a reload must keep its method and account creation mode, without
// persisting credentials or callback parameters.
export function readEntryHistory(state, emailLinkEnabled = false) {
  const allowed = ["providers", "password", "reset"];
  if (emailLinkEnabled) allowed.push("email");
  const method = allowed.includes(state?.entryMethod) ? state.entryMethod : "providers";
  return { method, creating: method !== "reset" && state?.entryCreating === true };
}

export function nextEntryHistory(state, entryMethod, entryCreating, push) {
  return {
    ...state,
    entryMethod,
    entryCreating,
    entrySteps: (Number.isSafeInteger(state?.entrySteps) && state.entrySteps >= 0 ? state.entrySteps : 0) + Number(push),
  };
}

// A restored Firebase session may have kept its old access token. A 401 is
// recoverable once with a freshly acquired token, not an indefinite retry and
// never a retry under a different account. The caller owns the stage deadline.
export function createEntrySessionRecovery(currentUser) {
  const user = currentUser();
  let refreshed = false;
  function checkIdentity(signal) {
    signal?.throwIfAborted();
    if ((currentUser()?.uid ?? null) !== (user?.uid ?? null)) {
      throw new DOMException("Account changed.", "AbortError");
    }
  }
  async function checkedRead(read, signal) {
    checkIdentity(signal);
    const result = await read(signal);
    checkIdentity(signal);
    return result;
  }
  return async function readWithRecovery(read, signal) {
    try {
      return await checkedRead(read, signal);
    } catch (error) {
      checkIdentity(signal);
      if (error?.status !== 401 || refreshed || !user) throw error;
      await user.getIdToken(true);
      checkIdentity(signal);
      refreshed = true;
      return checkedRead(read, signal);
    }
  };
}

// An expired session remains rejected until Firebase has signed it out or a
// user-initiated sign-in succeeds. An SDK token observer racing with logout or
// account switching must not re-open the just-rejected workspace.
export function createEntryIdentityGate() {
  let previousUid;
  let expiredUid = null;
  return {
    expire(uid) {
      expiredUid = uid || null;
      previousUid = null;
    },
    accept(value, current, explicit = false) {
      const uid = value?.uid ?? null;
      if (uid !== (current?.uid ?? null) || (uid && uid === expiredUid && !explicit)) return null;
      expiredUid = null;
      const changed = uid !== previousUid;
      previousUid = uid;
      return { changed };
    },
  };
}
