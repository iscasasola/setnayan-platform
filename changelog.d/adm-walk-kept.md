### Fixed: an admin's typed words survive a press that does not land

On a phone with no signal, sending a help reply opened "This surface crashed" and the reply was gone; sending papers back without ticking one wiped the reason. Help replies, sending papers back, demoting a shop, review appeals, payment and deposit disputes, asking a buyer to resubmit and turning down a deletion now keep the words and say what happened under the form (`app/admin/_components/kept-form.tsx`). Anywhere else in Admin a dropped connection says so instead of calling it a crash. Revoking a founder seat asks first. Guard: `app/admin/an-admin-form-keeps-its-words.test.ts`.

SPEC IMPACT: None.
