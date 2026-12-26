/** What somebody who may not send invitations reads where every guest's own link would be (`maySendInvitations`). */
export function InvitationsAreSentBy() {
  return (
    <div className="mx-auto w-full max-w-xl tab:max-w-3xl px-4 pb-24 pt-4 sm:px-6">
      <p role="status" data-invitations-sent-by="" className="mt-6 rounded-xl bg-ink/[0.04] p-4 text-sm text-ink/70">
        The hosts send the invitations, and anyone they gave the Event Hub to edit.
      </p>
    </div>
  );
}
