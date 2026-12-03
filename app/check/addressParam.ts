/** What a page gets that has the address, or the $handle, it is about in its own address. */
export type AddressProps = { params: Promise<{ address: string }> };

export const inputOf = async (params: AddressProps["params"]) => decodeURIComponent((await params).address);
