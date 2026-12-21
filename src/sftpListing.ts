import type { SFTPFile } from 'tabby-ssh'

/**
 * Pure projection of a directory listing into the rows the panel renders.
 *
 * Kept out of `SidebarPlusSftpBrowserComponent` so the ordering rules are
 * testable and the component only owns the caches that avoid re-diffing
 * Angular's `*ngFor` on every change-detection pass.
 */

export type SftpSortKey = 'name'|'date'|'size'

export interface ListingDisplayOptions {
    showHidden: boolean
    foldersFirst: boolean
    locale: string
    sortKey?: SftpSortKey
    sortDescending?: boolean
    /**
     * The panel's own dotfile rule. Defaults to "name starts with a dot", which
     * is exactly `sftpFormat.isHidden()` — passed in so this module stays
     * importable by Node's test runner without a local extension-qualified
     * import.
     */
    isHidden?: (file: SFTPFile) => boolean
}

/**
 * `filteredFileList` with the dotfiles dropped when asked, sorted the way the
 * panel displays it: folders first when enabled, then by the chosen key
 * (`name`, `date`, or `size`) and direction, breaking ties by name ascending.
 */
export function sortAndFilterListing (files: SFTPFile[], options: ListingDisplayOptions): SFTPFile[] {
    const isHidden = options.isHidden ?? (file => file.name.startsWith('.'))
    const sortKey = options.sortKey ?? 'name'
    const dir = options.sortDescending ? -1 : 1
    const byName = (a: SFTPFile, b: SFTPFile): number =>
        // Locale-aware and case-insensitive: readdir returns whatever
        // order the server felt like, which is rarely one a human reads.
        a.name.localeCompare(b.name, options.locale, { sensitivity: 'base' })
    const result = files.filter(f => options.showHidden || !isHidden(f))
    result.sort((a, b) => {
        if (options.foldersFirst && a.isDirectory !== b.isDirectory) {
            return a.isDirectory ? -1 : 1
        }
        let cmp = 0
        if (sortKey === 'date') {
            const ta = a.modified instanceof Date ? a.modified.getTime() : new Date(a.modified).getTime()
            const tb = b.modified instanceof Date ? b.modified.getTime() : new Date(b.modified).getTime()
            cmp = (isNaN(ta) ? 0 : ta) - (isNaN(tb) ? 0 : tb)
        } else if (sortKey === 'size') {
            cmp = (a.isDirectory ? 0 : a.size) - (b.isDirectory ? 0 : b.size)
        }
        if (cmp !== 0) {
            return cmp * dir
        }
        return sortKey === 'name' ? byName(a, b) * dir : byName(a, b)
    })
    return result
}

/**
 * Formats new rows, reusing any row whose `SFTPFile` object survived the last
 * listing merge.
 *
 * `applyListing()` keeps the existing entry object for every unchanged entry,
 * so after a refresh where one file changed, only that file is formatted again.
 */
export function reuseListingRows<TRow extends { item: SFTPFile }> (
    source: SFTPFile[],
    previous: TRow[],
    makeRow: (item: SFTPFile) => TRow,
): TRow[] {
    const byItem = new Map(previous.map(row => [row.item, row]))
    return source.map(item => byItem.get(item) ?? makeRow(item))
}
