import { Injectable, OnDestroy } from '@angular/core'
import { Subscription } from 'rxjs'
import { AppService, ConfigService, NotificationsService } from 'tabby-core'
import { checkHost } from './hostCompat'
import { SidebarPlusI18nService } from './i18n'

const TRANSFERS_SUPPRESSION_OWNER = 'tabby-better-sidebar'

/**
 * Host chrome bridge for the sidebar plugin.
 *
 * The sidebar itself is contributed through Tabby's `SidebarContribution`
 * (`kind: 'owner'`, see sidebarContribution.ts). This service runs the startup
 * compatibility report and suppresses Tabby's built-in transfers dropdown via
 * `AppService.setNativeTransfersMenuSuppressed` while the plugin shows those
 * transfers itself.
 */
@Injectable({ providedIn: 'root' })
export class SidebarPlusMountService implements OnDestroy {
    private hostFatal = false
    private readySub: Subscription|null = null
    private configSub: Subscription|null = null

    constructor (
        private app: AppService,
        private config: ConfigService,
        private notifications: NotificationsService,
        private i18n: SidebarPlusI18nService,
    ) {
        this.readySub = this.app.ready$.subscribe(() => {
            this.verifyHost()
            this.sync()
            this.configSub?.unsubscribe()
            this.configSub = this.config.changed$.subscribe(() => this.sync())
        })
    }

    ngOnDestroy (): void {
        this.readySub?.unsubscribe()
        this.readySub = null
        this.configSub?.unsubscribe()
        this.configSub = null
        this.app.setNativeTransfersMenuSuppressed(TRANSFERS_SUPPRESSION_OWNER, false)
    }

    private verifyHost (): void {
        const report = checkHost()
        this.hostFatal = report.fatal
        if (!report.failed.length) {
            return
        }

        const lost = report.failed.map(p => this.i18n.t(p.feature.message, p.feature.params)).join(', ')
        console.error(
            '[tabby-better-sidebar] Host compatibility check failed:',
            report.failed.map(p => p.id).join(', '),
            '— this version of Tabby no longer provides what the plugin expects.',
        )
        this.notifications.error(
            report.fatal
                ? this.i18n.t('tabby-better-sidebar cannot start on this version of Tabby — see the console for details')
                : this.i18n.t('tabby-better-sidebar: {lost} — unavailable on this version of Tabby', { lost }),
        )
    }

    private sync (): void {
        const enabled = !this.hostFatal && (this.config.store.sidebarPlus?.enabled ?? true)
        const sp = this.config.store.sidebarPlus
        const panelShown = (sp?.showSftp ?? true) && (sp?.showTransfers ?? true)
        const hide = enabled && panelShown && (sp?.hideNativeTransfersMenu ?? true)
        this.app.setNativeTransfersMenuSuppressed(TRANSFERS_SUPPRESSION_OWNER, hide)
    }
}
