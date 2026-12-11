import { Injectable, OnDestroy } from '@angular/core'
import { Subscription } from 'rxjs'
import { AppService, ConfigService, NotificationsService } from 'tabby-core'
import { checkHost } from './hostCompat'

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

        const lost = report.failed.map(p => p.feature).join(', ')
        console.error(
            '[tabby-better-sidebar] Contrôle de compatibilité échoué :',
            report.failed.map(p => p.id).join(', '),
            '— cette version de Tabby ne fournit plus ce que le plugin attend.',
        )
        this.notifications.error(
            report.fatal
                ? 'tabby-better-sidebar ne peut pas démarrer sur cette version de Tabby — voir la console pour le détail'
                : `tabby-better-sidebar : ${lost} — indisponible sur cette version de Tabby`,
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
