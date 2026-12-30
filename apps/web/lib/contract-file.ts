import { contractFileRef } from '@/lib/contract-file-ref';
import { vendorContractFilePolicy } from '@/lib/r2-client-ref';
import { displayUrlForPrivateStoredAsset } from '@/lib/uploads';

/** A signed link to the PDF, or null when there is none to give (the page then says so). */
export async function contractFileHref(contract: {
  file_url: string | null | undefined;
  vendor_profile_id: string | null | undefined;
}): Promise<string | null> {
  const ref = contractFileRef(contract.file_url, contract.vendor_profile_id);
  if (!ref) return null;
  try {
    return await displayUrlForPrivateStoredAsset(ref, vendorContractFilePolicy(contract.vendor_profile_id!));
  } catch (e) {
    console.error('[contracts] could not sign the file link:', e);
    return null;
  }
}
