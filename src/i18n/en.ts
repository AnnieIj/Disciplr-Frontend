/**
 * Canonical English message catalog.
 *
 * Every translation key in the application is derived from this object.
 * Referencing a key not present here fails TypeScript type-checking.
 *
 * Conventions:
 * - Interpolation: `{name}` placeholders replaced from params.
 * - Plurals: `singular|plural` paired with a numeric `{count}` param.
 */
export const en = {
  // Language selector
  'i18n.selectLanguage': 'Language',

  // Shared primitives
  'common.emptyStateTitle': 'Nothing to display',
  'common.emptyStateDescription': 'There is nothing to show right now.',
  'common.closeModal': 'Close modal',
  'common.cancel': 'Cancel',
  'common.confirm': 'Confirm',
  'common.confirmDecision': 'Confirm {decision}',
  'common.submitting': 'Submitting…',
  'common.confirmValidation': 'Confirm Validation',
  'common.finalDecision': 'Final Decision',
  'common.approve': 'Approve',
  'common.reject': 'Reject',
  'common.irreversibleAction': 'Irreversible Action',
  'common.actionNotification': 'Action Notification',
  'common.approvalWarning':
    'Approval will trigger an on-chain transaction to release vault funds. This action cannot be undone.',
  'common.rejectionWarning':
    'Rejection will notify the vault owner to revise and resubmit. Funds will remain locked in the vault.',
  'common.reviewEvidence': 'Review Evidence',
  'common.viewSubmittedProof': 'View submitted proof',
  'common.verificationNotes': 'Verification Notes',
  'common.rejectionReasonRequiredPlaceholder': 'Reason for rejection is required...',
  'common.optionalCommentsPlaceholder': 'Add optional comments for the owner...',
  'common.notesRequiredForRejection': 'Notes are required for rejection.',
  'common.affectedValidations':
    'This action will affect {count} validation.|This action will affect {count} validations.',

  'status.active': 'Active',
  'status.activeDescription': 'This vault is currently active.',
  'status.pendingValidation': 'Pending Validation',
  'status.pendingValidationDescription': 'Awaiting verifier validation.',
  'status.completed': 'Completed',
  'status.completedDescription': 'All milestones have been completed.',
  'status.failed': 'Failed',
  'status.failedDescription': 'This operation failed.',
  'status.cancelled': 'Cancelled',
  'status.cancelledDescription': 'This vault has been cancelled.',
  'status.approved': 'Approved',
  'status.approvedDescription': 'This milestone has been approved.',
  'status.rejected': 'Rejected',
  'status.rejectedDescription': 'This milestone was rejected.',
  'status.unknown': 'Unknown',
  'status.unknownDescription': 'Status unavailable.',

  'countdown.overdue': 'Overdue',
  'countdown.invalidDeadline': 'Invalid deadline',
  'countdown.deadlineAria': 'Deadline {date}. {countdown}',
  'countdown.dayUnit': 'day|days',
  'countdown.hourUnit': 'hour|hours',
  'countdown.minuteUnit': 'minute|minutes',
  'countdown.daysHoursRemaining': '{days} {dayUnit} {hours} {hourUnit} remaining',
  'countdown.hoursMinutesRemaining': '{hours} {hourUnit} {minutes} {minuteUnit} remaining',
  'countdown.minutesRemaining': '{minutes} {minuteUnit} remaining',

  'pagination.ariaLabel': 'Pagination',
  'pagination.pageStatus': 'Page {currentPage} of {pageCount}',
  'pagination.previous': 'Previous',
  'pagination.next': 'Next',
  'pagination.goPreviousPage': 'Go to previous page',
  'pagination.goNextPage': 'Go to next page',
  'pagination.goToPage': 'Go to page {page}',
  'pagination.jumpToPage': 'Jump to page',
  'pagination.go': 'Go',
  'pagination.invalidPageRange': 'Enter a page number between 1 and {pageCount}.',
  'pagination.totalItems': '{count} total item|{count} total items',

  // Layout — navigation & header
  'nav.skipToMain': 'Skip to main content',
  'nav.brandAria': 'Disciplr home',
  'nav.mainAria': 'Main navigation',
  'nav.openMenu': 'Open navigation menu',
  'nav.home': 'Home',
  'nav.dashboard': 'Dashboard',
  'nav.vaults': 'Vaults',
  'nav.verifier': 'Verifier',
  'nav.analytics': 'Analytics',
  'nav.docs': 'Docs',
  'nav.help': 'Help',
  'nav.transactions': 'Transactions',
  'nav.createVault': 'Create Vault',

  // Layout — footer
  'footer.github': 'GitHub',
  'footer.liveDemo': 'Live demo',
  'footer.docs': 'Docs',

  // Home page
  'home.hero.title': 'Secure Time\u2011Locked Capital Vaults on Stellar',
  'home.hero.subtitle':
    'Time\u2011locked capital vaults on Stellar that release on validation or redirect on failure.',
  'home.hero.primaryCta': 'Create Your First Vault',
  'home.hero.demoCta': 'Try the demo account',
  'home.hero.dashboardLink': 'Dashboard',
  'home.hero.myVaultsLink': 'My Vaults',
  'home.howItWorks.title': 'How It Works',
  'home.howItWorks.step1.title': '1. Connect Your Wallet',
  'home.howItWorks.step1.body':
    'Link your Stellar wallet securely to get started.',
  'home.howItWorks.step2.title': '2. Create a Vault',
  'home.howItWorks.step2.body':
    'Deposit USDC and set your success milestones.',
  'home.howItWorks.step3.title': '3. Achieve or Redirect',
  'home.howItWorks.step3.body':
    'Funds release on success or redirect automatically.',
  'home.stellar.title': 'Built on Stellar & Soroban',
  'home.stellar.whyStellarTitle': 'Why Stellar?',
  'home.stellar.whyStellarBody':
    'Fast, low-cost transactions enable global, borderless finance. Trusted by millions for secure asset transfers.',
  'home.stellar.whySorobanTitle': 'Why Soroban?',
  'home.stellar.whySorobanBody':
    'Smart contracts bring programmability to money. Automate complex financial agreements with rock-solid security.',
  'home.stellar.learnMoreSummary': 'Learn more about Stellar and Soroban',
  'home.stellar.learnMoreBody':
    'Stellar is a decentralized network for fast, low-cost cross-border payments. Soroban extends it with smart contract capabilities, making it ideal for programmable finance like Disciplr.',
  'home.trust.title': 'Trusted & Secure',
  'home.trust.audited': 'Audited Smart Contracts',
  'home.trust.nonCustodial': 'Non-Custodial',
  'home.trust.instantSettlements': 'Instant Settlements',
  'home.trust.footnote':
    "Disciplr leverages Stellar's proven infrastructure, used by organizations worldwide for secure financial operations.",
  'home.finalCta.title': 'Ready to Secure Your Future?',
  'home.finalCta.subtitle':
    'Join thousands building unstoppable financial discipline.',

  // Dashboard page
  'dashboard.title': 'Dashboard',
  'dashboard.subtitle': 'Your vault overview at a glance.',
  'dashboard.connectPrompt.title': 'Connect your wallet to see your vaults',
  'dashboard.connectPrompt.body':
    'Your vaults, activity and deadlines appear here once a wallet is connected.',
  'dashboard.connectPrompt.cta': 'Connect wallet',
  'dashboard.summary.totalLocked': 'Total Locked',
  'dashboard.summary.activeVaults': 'Active Vaults',
  'dashboard.summary.pendingMilestones': 'Pending Milestones',
  'dashboard.summary.completionRate': 'Completion Rate',
  'dashboard.summary.allTime': 'all time',
  'dashboard.actions.createVault': '+ Create Vault',
  'dashboard.actions.viewAllVaults': 'View All Vaults',
  'dashboard.actions.verifyMilestone': 'Verify Milestone',
  'dashboard.atRisk.title': '⚠️ At Risk ({count})',
  'dashboard.atRisk.description':
    'These vaults need immediate attention — their deadlines are approaching or critical.',
  'dashboard.yourVaults.title': 'Your vaults',
  'dashboard.yourVaults.viewAll': 'View all →',
  'dashboard.yourVaults.loading': 'Loading vaults…',
  'dashboard.yourVaults.error': 'Failed to load vaults.',
  'dashboard.yourVaults.retry': 'Retry',
  'dashboard.yourVaults.emptyTitle': 'No vaults yet',
  'dashboard.yourVaults.emptyBody':
    'Create your first vault to start locking capital.',
  'dashboard.yourVaults.emptyCta': 'Create Vault',
  'dashboard.yourVaults.unverifiedCount':
    '{count} vault could not be verified and is not shown.|{count} vaults could not be verified and are not shown.',
  'dashboard.recentActivity.title': 'Recent Activity',
  'dashboard.activity.created': 'Vault created',
  'dashboard.activity.validated': 'Milestone validated',
  'dashboard.activity.released': 'Funds released',
  'dashboard.activity.redirected': 'Funds redirected',
  'dashboard.activity.other': 'Vault activity',
  'dashboard.successRate.title': 'Success Rate',
  'dashboard.successRate.lastSixMonths': 'Last 6 months',

  // Vaults page
  'vaults.title': 'Vaults',
  'vaults.subtitle': 'Explore, track, and manage capital lockup vaults.',
  'vaults.createCta': 'Create Vault',
  'vaults.scope.all': 'All Vaults',
  'vaults.scope.mine': 'Created by me',
  'vaults.scope.verifying': 'Verifying',
  'vaults.search.label': 'Search vaults',
  'vaults.search.placeholder': 'Search by name or id…',
  'vaults.search.ariaLabel': 'Search vaults by name or id',
  'vaults.sort.label': 'Sort:',
  'vaults.sort.ariaLabel': 'Sort vaults',
  'vaults.sort.newest': 'Newest first',
  'vaults.sort.oldest': 'Oldest first',
  'vaults.sort.deadlineSoonest': 'Deadline (soonest)',
  'vaults.sort.deadlineLatest': 'Deadline (latest)',
  'vaults.sort.amountHighToLow': 'Amount (high to low)',
  'vaults.sort.amountLowToHigh': 'Amount (low to high)',
  'vaults.status.tablistAria': 'Filter vaults by status',
  'vaults.status.all': 'All',
  'vaults.status.active': 'Active',
  'vaults.status.pending_validation': 'Pending Validation',
  'vaults.status.completed': 'Completed',
  'vaults.status.failed': 'Failed',
  'vaults.status.cancelled': 'Cancelled',
  'vaults.loading': 'Loading vaults...',
  'vaults.retry': 'Retry',
  'vaults.empty.message': 'No vaults found matching your filters.',
  'vaults.empty.cta': 'Create a new vault',
  'vaults.paginationAria': 'Vaults pagination',

  // Create Vault — sections
  'createVault.sections.amountLabel': 'Amount (USDC)',
  'createVault.sections.amountExceedsBalance':
    'Amount exceeds your available USDC balance ({balance}).',
  'createVault.sections.deadlineLabel': 'Deadline (ISO date)',
  'createVault.sections.successAddressLabel':
    'Success destination (Stellar address)',
  'createVault.sections.failureAddressLabel':
    'Failure destination (Stellar address)',
  'createVault.sections.verifierAddressLabel': 'Verifier address',
  'createVault.sections.milestonesHeading': 'Milestones',
  'createVault.sections.milestonesDescription':
    'Add each delivery checkpoint with clear validation criteria.',
  'createVault.sections.milestoneLegend': 'Milestone {index}',
  'createVault.sections.milestoneTitleLabel': 'Milestone {index} title',
  'createVault.sections.milestoneTitlePlaceholder': 'Design approved',
  'createVault.sections.milestoneCriteriaLabel': 'Milestone {index} criteria',
  'createVault.sections.milestoneCriteriaPlaceholder':
    'Signed approval from the verifier',
  'createVault.sections.moveUp': 'Move up',
  'createVault.sections.moveDown': 'Move down',
  'createVault.sections.remove': 'Remove',
  'createVault.sections.removeMilestoneAria': 'Remove milestone {index}',
  'createVault.sections.addMilestone': 'Add milestone',

  // Create Vault — review
  'createVault.review.incompleteTitle': 'Incomplete Vault Details',
  'createVault.review.incompleteBody':
    'Missing required vault details. Please go back and complete the form.',
  'createVault.review.title': 'Review Vault Details',
  'createVault.review.description':
    'Confirm the vault details before creating it. This action is irreversible once submitted.',
  'createVault.review.vaultName': 'Vault name',
  'createVault.review.amount': 'Amount (USDC)',
  'createVault.review.deadline': 'Deadline',
  'createVault.review.successDestination':
    'Success destination (If you succeed, funds go to …)',
  'createVault.review.failureDestination':
    'Failure destination (If you fail, funds go to …)',
  'createVault.review.verifierAddress': 'Verifier address',
  'createVault.review.milestones': 'Milestones',
  'createVault.review.serverRejected':
    'Vault creation was rejected. Review the server messages and edit the details before trying again.',
  'createVault.review.matchingVaultsAria': 'Matching vaults',
  'createVault.review.offlineNotice':
    'You are currently offline. Actions are disabled until reconnected.',
  'createVault.review.unavailableNotice':
    'The Disciplr service is currently unavailable. Actions are disabled.',
  'createVault.review.backToEdit': 'Back to edit',
  'createVault.review.checking': 'Checking...',
  'createVault.review.submitting': 'Submitting...',
  'createVault.review.tryAgain': 'Try again',
  'createVault.review.statusUnknown': 'Status unknown',
  'createVault.review.confirmVault': 'Confirm Vault',
  'createVault.review.checkAgain': 'Check again',
  'createVault.review.field.verifier': 'Verifier',
  'createVault.review.field.amount': 'Amount',
  'createVault.review.field.deadline': 'Deadline',
  'createVault.review.field.successDestination': 'Success destination',
  'createVault.review.field.failureDestination': 'Failure destination',
  'createVault.review.field.milestone': 'Milestone',

  // Create Vault — evidence upload
  'createVault.evidence.defaultLabel': 'Evidence URL',
  'createVault.evidence.invalidUrl':
    'Enter a safe evidence URL starting with http:// or https://.',
  'createVault.evidence.hint':
    'Attach a public http or https link to milestone evidence.',
  'createVault.evidence.linkAccepted': 'Evidence link accepted: {url}',
  'createVault.evidence.dropZoneAria':
    'Drop evidence file here or click to browse',
  'createVault.evidence.dropToAttach': 'Drop file to attach',
  'createVault.evidence.fileAttached': 'File attached: {name}',
  'createVault.evidence.dragAndDropPrefix': 'Drag and drop a file here, or',
  'createVault.evidence.browse': 'browse',
  'createVault.evidence.acceptedTypes': 'Accepted types: {types}',
  'createVault.evidence.maxSize': 'Max size: {size} MB',
  'createVault.evidence.removeFile': 'Remove file',
  'createVault.evidence.attachEvidence': 'Attach Evidence',
  'createVault.evidence.error.invalidType':
    'File type not accepted. Allowed types: {types}.',
  'createVault.evidence.error.tooLarge':
    'File is too large ({fileMb} MB). Maximum allowed size is {limitMb} MB.',
  'createVault.evidence.error.signatureMismatch':
    "File content doesn't match its type",
  'createVault.evidence.error.multipleFiles':
    'Only one file can be attached at a time.',

  // Create Vault — validation codes
  'createVault.validation.name.required': 'Enter a vault name.',
  'createVault.validation.name.controlCharacters':
    'Vault name cannot contain control characters.',
  'createVault.validation.name.length':
    'Vault name must be between {min} and {max} characters.',
  'createVault.validation.amount.invalid':
    'Enter a positive USDC amount with up to 7 decimal places.',
  'createVault.validation.deadline.inPast': 'Choose a future deadline.',
  'createVault.validation.address.invalid':
    'Enter a valid Stellar public key starting with G or C.',
  'createVault.validation.address.contractNotSupported':
    "Enter a Stellar account address (starts with G). Contract addresses aren't supported yet.",
  'createVault.validation.failureAddress.sameAsSuccess':
    'Failure destination must be different from success destination.',
  'createVault.validation.verifier.required': 'Enter a verifier address.',
  'createVault.validation.verifier.isCreator': 'Verifier cannot be you.',
  'createVault.validation.verifier.sameAsSuccess':
    'Verifier must be different from the success destination.',
  'createVault.validation.verifier.sameAsFailure':
    'Verifier must be different from the failure destination.',
  'createVault.validation.milestones.required': 'Add at least one milestone.',
  'createVault.validation.milestone.title.required': 'Enter a milestone title.',
  'createVault.validation.milestone.title.unique':
    'Milestone titles must be unique.',
  'createVault.validation.milestone.title.tooLong':
    'Milestone title must be {max} characters or fewer.',
  'createVault.validation.milestone.criteria.required':
    'Enter milestone criteria.',
  'createVault.validation.milestone.criteria.tooLong':
    'Milestone criteria must be {max} characters or fewer.',

  // Help Center & Help Article
  'help.eyebrow': 'Help Center',
  'help.title': 'Get unstuck with fast answers',
  'help.subtitle':
    'Explore guides and technical documentation for vault setup, wallet troubleshooting, verification workflows, and smart contract mechanics.',
  'help.search.placeholder': 'Search help articles',
  'help.search.ariaLabel': 'Search help articles',
  'help.search.submit': 'Search',
  'help.categories.heading': 'Browse by Category',
  'help.categories.openSearch': 'Open search results',
  'help.category.vaults': 'Vaults',
  'help.category.vaults.description':
    'Create, manage, and monitor vault activity.',
  'help.category.wallets': 'Wallets',
  'help.category.wallets.description':
    'Understand network mismatches and wallet setup.',
  'help.category.verifier': 'Verifier',
  'help.category.verifier.description':
    'Review pending validations and approvals.',
  'help.featured.heading': 'Featured Articles',
  'help.openArticle': 'Open article',
  'help.openArticleArrow': 'Open article →',
  'help.search.resultsCount':
    '{count} result for “{query}”|{count} results for “{query}”',
  'help.search.backHome': 'Back to Help Center home',
  'help.search.emptyTitle': 'No articles found matching “{query}”',
  'help.search.emptyBody':
    "We couldn't find any articles with all your search terms. Try checking your spelling or explore one of these popular categories:",
  'help.support.heading': 'Still need help?',
  'help.support.liveChat.title': 'Live Chat',
  'help.support.liveChat.detail':
    'Live chat support is currently unavailable. Please reach out via email or Discord.',
  'help.support.liveChat.status': 'Unavailable',
  'help.support.email.title': 'Email',
  'help.support.community.title': 'Community Forum',
  'help.support.community.detail':
    'Join the Disciplr Discord and discuss setup or troubleshooting.',
  'help.article.breadcrumbAria': 'Breadcrumb',
  'help.article.updated': 'Updated {date}',
  'help.article.tocHeading': 'On this page',
  'help.article.englishOnly': 'This article is available in English only.',
  'help.article.dismissNote': 'Dismiss notice',
  'help.article.helpfulQuestion': 'Was this article helpful?',
  'help.article.helpfulYes': 'Yes',
  'help.article.helpfulNo': 'No',
  'help.article.feedbackThanks': 'Thank you for your feedback!',
  'help.article.relatedHeading': 'Related Articles',
  'help.article.backToHelp': '← Back to Help Center',

  // Not Found page
  'notFound.title': 'Page Not Found',
  'notFound.body':
    "The page you're looking for doesn't exist or has been moved. Let's get you back on track.",
  'notFound.didYouMean': 'Did you mean',
  'notFound.suggestedPagesAria': 'Suggested pages',
  'notFound.goHome': 'Go to Home',
  'notFound.goBack': 'Go Back',
  'notFound.popularPages': 'Popular Pages',
  'notFound.route.verifierQueue': 'Pending Validations',
  'notFound.route.verifierHistory': 'Validation History',
  'notFound.route.helpSearch': 'Help Search',
  'notFound.route.notifications': 'Notifications',
  'notFound.route.notificationSettings': 'Notification Settings',

  // Privacy
  'nav.privacy': 'Privacy',
  'privacy.title': 'Privacy & data',
  'privacy.subtitle': 'Download your data or delete your Disciplr account.',
  'privacy.download.title': 'Download my data',
  'privacy.download.body': 'Get a copy of your Disciplr vault data as a JSON file.',
  'privacy.download.action': 'Download my data',
  'privacy.download.loading': 'Preparing export...',
  'privacy.download.success': 'Your data export was downloaded.',
  'privacy.download.error': 'Could not download your data. Please try again.',
  'privacy.delete.title': 'Delete my account',
  'privacy.delete.body': 'This permanently deletes your account data from Disciplr. Local wallet data on this device will also be cleared.',
  'privacy.delete.confirmLabel': 'Type {address} to confirm',
  'privacy.delete.confirmPlaceholder': 'Truncated wallet address',
  'privacy.delete.action': 'Delete my account',
  'privacy.delete.loading': 'Deleting account...',
  'privacy.delete.success': 'Your account was deleted and local data was cleared.',
  'privacy.delete.error': 'Could not delete your account. Please try again.',
  'privacy.clearLocal.title': 'Clear local data only',
  'privacy.clearLocal.body': 'Remove wallet-scoped drafts, notifications, notes, templates, and recents from this browser only.',
  'privacy.clearLocal.action': 'Clear local data',
  'privacy.clearLocal.success': 'Local wallet data cleared.',
  'privacy.rateLimited': 'Too many requests. Try again in {seconds}s.',
  'privacy.noWallet': 'Connect a wallet to manage your privacy data.',

  // Docs page
  // `<name>…</name>` marks inline markup and `{name}` marks verbatim code or URLs;
  // both are filled in by `Docs.tsx` and must be kept in every translation.
  'docs.title': 'Documentation',
  'docs.intro':
    'Disciplr turns a commitment into a vault: lock USDC against milestones, let a verifier confirm progress, and funds release to your success destination or redirect to a failure destination you chose in advance.',
  'docs.howItWorks.title': 'How it works',
  'docs.howItWorks.connect':
    '<b>Connect</b> a Freighter wallet on Stellar testnet, or choose the built-in <i>Demo account</i> (no wallet needed).',
  'docs.howItWorks.create':
    '<b>Create a vault</b> at <createLink>Create Vault</createLink>: amount, deadline, milestones, and the success and failure destination addresses.',
  'docs.howItWorks.validate':
    '<b>Validate milestones</b> from the vault page. When every milestone is validated the vault completes and funds release to the success address.',
  'docs.howItWorks.cancel':
    '<b>Cancel or miss</b> the commitment and funds redirect to the failure address.',
  'docs.pages.title': 'Pages',
  'docs.pages.dashboard':
    '<dashboardLink>Dashboard</dashboardLink>: totals, upcoming deadlines, at-risk vaults, recent activity.',
  'docs.pages.vaults':
    '<vaultsLink>Vaults</vaultsLink>: every vault with status filters. Open one for milestones, timeline and actions.',
  'docs.pages.transactions':
    '<transactionsLink>Transactions</transactionsLink>: create, validate, release and redirect events.',
  'docs.pages.verifier':
    "<verifierLink>Verifier</verifierLink>: queue and history for people validating other people's milestones.",
  'docs.pages.analytics':
    '<analyticsLink>Analytics</analyticsLink>: charts across vaults. <helpLink>Help</helpLink>: FAQs and search.',
  'docs.api.title': 'API',
  'docs.api.body':
    'The app talks to the public Disciplr API ({envVar}). Browse it at {apiUrl}, or fetch the <specLink>OpenAPI spec</specLink>.',
  'docs.runLocally.title': 'Run locally',
  'docs.runLocally.offline':
    'Without {envVar} the app runs offline on bundled sample data.',
  'docs.demo.title': 'Demo limitations',
  'docs.demo.body':
    'This deployment is a testnet demo. Vault settlement is simulated by the API (no real funds move), and the demo account makes you your own verifier so you can walk through the full flow alone.',
  'docs.copy.api': 'Copy API example commands',
  'docs.copy.setup': 'Copy setup command',
  'docs.copy.copied': 'Copied',
  'docs.copy.failed': 'Could not copy. Select the text and copy it manually.',

  // Analytics page
  'analytics.title': 'Analytics',
  'analytics.subtitle': 'Track your vault performance and accountability patterns.',
  'analytics.loadError': 'Analytics data could not be loaded. Please retry.',
  'analytics.retry': 'Retry',
  'analytics.period.7d': '7d',
  'analytics.period.30d': '30d',
  'analytics.period.90d': '90d',
  'analytics.period.1y': '1y',
  'analytics.period.all': 'All',
  'analytics.chart.thisPeriod': 'This Period %',
  'analytics.chart.failed': 'Failed %',
  'analytics.chart.prevPeriodPercent': 'Prev Period %',
  'analytics.chart.usdcLocked': 'USDC Locked',
  'analytics.chart.prevPeriod': 'Prev Period',
  'analytics.chart.milestonesCompleted': 'Milestones Completed',
  'analytics.kpi.title': 'Key Metrics',
  'analytics.kpi.totalCapital': 'Total Capital Locked',
  'analytics.kpi.successRate': 'Success Rate',
  'analytics.kpi.totalMilestones': 'Total Milestones',
  'analytics.kpi.usdc': 'USDC',
  'analytics.kpi.average': 'Average',
  'analytics.kpi.allTime': 'All time',
  'analytics.kpi.vsPrev': '{value} vs prev',
  'analytics.performance.title': 'Performance Charts',
  'analytics.performance.comparing': 'Comparing with previous period',
  'analytics.charts.emptyWithPeriod': 'No data for this period ({period}).',
  'analytics.charts.empty': 'No data for this period.',
  'analytics.charts.successTitle': 'Success Rate Over Time',
  'analytics.charts.capitalTitle': 'Capital Locked Over Time',
  'analytics.charts.milestoneTitle': 'Milestone Completion Trend',
  'analytics.charts.successSummary':
    'Line chart summarizing success and failure percentages for the selected {period} period.',
  'analytics.charts.successSummaryComparison':
    'Previous period success rate is included for comparison.',
  'analytics.charts.capitalSummary':
    'Area chart showing USDC capital locked over the selected {period} period.',
  'analytics.charts.capitalSummaryComparison':
    'Previous period capital is shown as a comparison area.',
  'analytics.charts.milestoneSummary':
    'Bar chart showing completed milestone counts for each point in the selected {period} period.',
  'analytics.charts.vaultStatus.completed': 'Completed',
  'analytics.charts.vaultStatus.active': 'Active',
  'analytics.charts.vaultStatus.failed': 'Failed',
  'analytics.charts.vaultStatus.cancelled': 'Cancelled',
  'analytics.vaultAnalytics.title': 'Vault Analytics',
  'analytics.vaultAnalytics.avgDuration': 'Average Vault Duration',
  'analytics.vaultAnalytics.avgAmount': 'Average Vault Amount',
  'analytics.vaultAnalytics.daysValue': '{count} days',
  'analytics.vaultAnalytics.amountValue': '{amount} USDC',
  'analytics.vaultAnalytics.byStatus': 'Vaults by Status',
  'analytics.vaultAnalytics.byStatusSummary':
    'Donut chart summarizing the current vault status distribution.',
  'analytics.vaultAnalytics.statsTitle': 'Vault Stats',
  'analytics.vaultAnalytics.commonMilestones': 'Most Common Milestone Types',
  'analytics.vaultAnalytics.milestoneTypes.dailyExercise': 'Daily Exercise',
  'analytics.vaultAnalytics.milestoneTypes.studyGoal': 'Study Goal',
  'analytics.vaultAnalytics.milestoneTypes.noSpending': 'No Spending',
  'analytics.vaultAnalytics.milestoneTypes.reading': 'Reading',
  'analytics.vaultAnalytics.milestoneTypes.sleepSchedule': 'Sleep Schedule',
  'analytics.behavioral.title': 'Behavioral Insights',
  'analytics.behavioral.currentStreak': 'Current Streak',
  'analytics.behavioral.currentStreakCaption': 'consecutive successes 🔥',
  'analytics.behavioral.bestPeriod': 'Best Period',
  'analytics.behavioral.bestPeriodRate': '{rate} success rate',
  'analytics.behavioral.noData': 'No data yet',
  'analytics.behavioral.quarterQ1': 'Q1',
  'analytics.behavioral.needsWork': 'Needs Work',
  'analytics.behavioral.needsWorkCaption': '3 failed vaults Jan–Mar',
  'analytics.behavioral.score': 'Accountability Score',
  'analytics.behavioral.scoreCaption': 'out of 100 · Top 15%',
  'analytics.capitalFlow.title': 'Capital Flow',
  'analytics.capitalFlow.released': 'Released to Success',
  'analytics.capitalFlow.releasedCaption': 'Paid out to {count} success addresses',
  'analytics.capitalFlow.redirected': 'Redirected on Failure',
  'analytics.capitalFlow.redirectedCaption': 'Sent to {count} failure destinations',
  'analytics.capitalFlow.feeSummary': 'Fee Summary',
  'analytics.capitalFlow.feeCaption': '{percent} platform fee on all vaults',
  'analytics.benchmark.title': 'Benchmarking — You vs Platform Average',
  'analytics.benchmark.you': 'You',
  'analytics.benchmark.platformAvg': 'Platform avg',
  'analytics.benchmark.youValue': '{direction} You: {value}',
  'analytics.benchmark.unitDays': 'd',
  'analytics.benchmark.metrics.successRate': 'Success Rate',
  'analytics.benchmark.metrics.avgDuration': 'Avg Duration',
  'analytics.benchmark.metrics.streak': 'Streak',
  'analytics.benchmark.metrics.milestonesPerMonth': 'Milestones/mo',
  'analytics.goals.title': 'Goal Setting & Tracking',
  'analytics.goals.subtitle': 'Set your targets for this period',
  'analytics.goals.targetRateLabel': 'Target Success Rate (%)',
  'analytics.goals.targetRateAria': 'Target success rate',
  'analytics.goals.current': 'Current: {value}',
  'analytics.goals.goal': 'Goal: {value}',
  'analytics.goals.achieved': '✓ Goal achieved!',
  'analytics.goals.toGo': '{value} to go',
  'analytics.goals.targetCapitalLabel': 'Target Capital Locked (USDC)',
  'analytics.goals.targetCapitalAria': 'Target capital locked',
  'analytics.goals.quickInsights': 'Quick Insights',
  'analytics.goals.tip.outperform': 'You outperform 85% of users',
  'analytics.goals.tip.streak': 'Keep your 5-vault streak going',
  'analytics.goals.tip.bestMonth': 'Best month was June (92%)',
  'analytics.team.title': 'Team & Organization Analytics',
  'analytics.team.enterpriseBadge': 'ENTERPRISE',
  'analytics.team.bannerTitle': 'Unlock Team Analytics with Enterprise',
  'analytics.team.bannerText':
    "Monitor your entire organization's accountability performance, compare members, and export team-wide reports.",
  'analytics.team.upgrade': 'Upgrade to Enterprise',
  'analytics.team.lockTitle': 'Enterprise Feature',
  'analytics.team.lockText': 'Upgrade to view team data',
  'analytics.team.members': 'Team Members',
  'analytics.team.vaultsCount': '{count} vault|{count} vaults',
  'analytics.team.successChart': 'Team Success Rate',
  'analytics.team.successChartSummary':
    'Locked enterprise preview bar chart showing example team member success rates.',
  'analytics.team.orgSummary': 'Organization Summary',
  'analytics.team.totalMembers': 'Total Members',
  'analytics.team.teamSuccessRate': 'Team Success Rate',
  'analytics.team.totalCapital': 'Total Capital Locked',
  'analytics.team.activeVaults': 'Active Vaults',
  'analytics.team.topPerformer': 'Top Performer',
  'analytics.team.topPerformerValue': '{name} ({rate})',
  'analytics.range.custom': 'Custom:',
  'analytics.range.startAria': 'Custom range start date',
  'analytics.range.endAria': 'Custom range end date',
  'analytics.range.clear': '✕ Clear',
  'analytics.range.clearAria': 'Clear custom date range',
  'analytics.range.compare': 'Compare Periods',
  'analytics.range.movingAvg': 'Moving Avg',
  'analytics.range.movingAvgTitle':
    'Toggle {count}-point moving average overlay on Success Rate chart',
  'analytics.range.errorValidDates': 'Enter valid start and end dates.',
  'analytics.range.errorOrder': 'Start date must be on or before end date.',
  'analytics.export.csv': 'CSV',
  'analytics.export.pdf': 'PDF Report',
  'analytics.export.loading': 'Loading...',
  'analytics.pdf.title': 'Disciplr Analytics Report',
  'analytics.pdf.periodGenerated': 'Period: {range}   •   Generated: {date}',
  'analytics.pdf.keyMetrics': 'Key Metrics',
  'analytics.pdf.totalCapitalLocked': 'Total Capital Locked',
  'analytics.pdf.successRate': 'Success Rate',
  'analytics.pdf.totalMilestones': 'Total Milestones',
  'analytics.pdf.periodLabel': 'Period',
  'analytics.pdf.vsPrevCapital': 'vs Previous Period (Capital)',
  'analytics.pdf.vsPrevSuccess': 'vs Previous Period (Success)',
  'analytics.pdf.noPriorData': 'No prior data',
  'analytics.pdf.performanceData': 'Performance Data',
  'analytics.pdf.colPeriod': 'PERIOD',
  'analytics.pdf.colSuccess': 'SUCCESS %',
  'analytics.pdf.colFailed': 'FAILED %',
  'analytics.pdf.colCapital': 'CAPITAL (USDC)',
  'analytics.pdf.colMilestones': 'MILESTONES',
  'analytics.pdf.capitalFlowSummary': 'Capital Flow Summary',
  'analytics.pdf.flowReleased': 'Released to Success Destinations',
  'analytics.pdf.flowRedirected': 'Redirected on Failure',
  'analytics.pdf.flowFee': 'Platform Fee (1%)',
  'analytics.pdf.footer': 'Generated by Disciplr — Accountability on Stellar',
  'analytics.pdf.page': 'Page 1 of 1',

  // Status banners
  'banner.connectivity.offline':
    "You're offline. Check your internet connection.",
  'banner.connectivity.apiDown':
    'Disciplr service is unavailable, retrying…',
  'banner.connectivity.since': ' · since {time}',
  'banner.connectivity.retry': 'Retry now',
  'banner.connectivity.retrying': 'Retrying…',

  'banner.networkMismatch.title': 'Wrong wallet network.',
  'banner.networkMismatch.body':
    'Freighter is on {actual}, but Disciplr expects {expected}. Switch Freighter before creating or validating vaults.',
  'banner.networkMismatch.switchAria': 'Switch Freighter network',
  'banner.networkMismatch.switchCta': 'Switch network',
  'banner.networkMismatch.dismissAria': 'Dismiss network mismatch warning',

  'banner.trustline.prefix':
    'Your wallet has no USDC trustline. To receive USDC, add a trustline to',
  'banner.trustline.suffix':
    'using Stellar Laboratory or your wallet app.',
  'banner.trustline.dismissAria': 'Dismiss trustline banner',

  'banner.networkFooter.ariaLabel': 'Network information',
  'banner.networkFooter.networkAria': 'Network: {network}',
  'banner.networkFooter.contractAria': 'Contract address: {address}',
  'banner.networkFooter.explorerAria':
    'View contract {address} on Stellar {network} explorer',
  'banner.networkFooter.viewOnExplorer': 'View on Explorer ↗',

  // Error boundary fallback
  'error.badge': '500 error',
  'error.title': 'Something went wrong',
  'error.body':
    "We couldn't complete that request. Please try again, or contact support with the reference ID below.",
  'error.referenceIdLabel': 'Reference ID',
  'error.referenceUnavailable': 'Unavailable',
  'error.tryAgain': 'Try again',
  'error.refresh': 'Refresh',
  'error.contactSupport': 'Contact support',

  // Notifications — settings, bell, and message panel
  'notifications.settings.title': 'Notification Settings',
  'notifications.settings.email': 'Email Notification',
  'notifications.settings.push': 'Push Notification',
  'notifications.settings.pushUnsupported':
    'This browser does not support desktop notifications, so push delivery is unavailable.',
  'notifications.settings.pushBlocked':
    "Desktop notifications are blocked for this site. Allow them in your browser's site settings, then turn Push Notification back on.",
  'notifications.settings.frequencyLabel': 'Notification Frequency',
  'notifications.settings.frequencyNotSet': 'Not set',
  'notifications.settings.frequencyOccurrence': 'Occurrence',
  'notifications.settings.frequencyDaily': 'Daily',
  'notifications.settings.frequencyWeekly': 'Weekly',
  'notifications.settings.frequencyNever': 'Never',
  'notifications.settings.quietHours': 'Quiet Hours',
  'notifications.settings.enableQuietHours': 'Enable Quiet Hours',
  'notifications.settings.quietHoursActiveNow': 'Quiet hours active now',
  'notifications.settings.quietHoursInactive': 'Quiet hours inactive',
  'notifications.settings.quietHoursStart': 'Quiet Hours Start',
  'notifications.settings.quietHoursEnd': 'Quiet Hours End',
  'notifications.settings.quietHoursInvalid':
    'Start and end times must be different.',
  'notifications.settings.reset': 'Reset Preferences',
  'notifications.settings.vaultTitle': 'Vault Notifications',
  'notifications.settings.vaultsLoading': 'Loading vaults...',
  'notifications.settings.vaultsError': 'Vaults could not be loaded.',
  'notifications.settings.vaultsEmpty': 'No vaults found.',
  'notifications.settings.vaultToggle': '{name} notifications',
  'notifications.bell.ariaLabel':
    'Notifications, {count} unread notification|Notifications, {count} unread notifications',
  'notifications.message.untitled': 'Untitled notification',
  'notifications.message.new': 'New',
  'notifications.message.delete': 'Delete',
  'notifications.message.close': 'Close message',
  'notifications.message.typeFallback': 'Notification',
  'notifications.message.type.vaultCreated': 'Vault created successfully',
  'notifications.message.type.milestoneValidated': 'Milestone validated',
  'notifications.message.type.vaultDeadlineApproaching':
    'Vault deadline approaching',
  'notifications.message.type.fundsReleased': 'Funds released',
  'notifications.message.type.fundsRedirected': 'Funds redirected',
  'notifications.message.type.verificationRequested': 'Verification requested',
  'notifications.message.type.systemAnnouncement': 'System announcement',
} as const;
