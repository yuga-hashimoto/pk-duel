/** Client/server compatibility for the shared card IDs. Increment whenever an
 * older client cannot safely read accounts or matches from the new catalog. */
export const CATALOG_REVISION = '2';
export const CATALOG_HEADER = 'x-pk-catalog';
