import type { PartialMessageCatalog } from './types';

/**
 * Spanish message catalog.
 *
 * Keys omitted here fall back to English (`en.ts`) with a dev-only warning.
 */
export const es: PartialMessageCatalog = {
  // Language selector
  'i18n.selectLanguage': 'Idioma',

  // Shared primitives
  'common.emptyStateTitle': 'Nada que mostrar',
  'common.emptyStateDescription': 'No hay nada que mostrar en este momento.',
  'common.closeModal': 'Cerrar ventana',
  'common.cancel': 'Cancelar',
  'common.confirm': 'Confirmar',
  'common.confirmDecision': 'Confirmar {decision}',
  'common.submitting': 'Enviando…',
  'common.confirmValidation': 'Confirmar validación',
  'common.finalDecision': 'Decisión final',
  'common.approve': 'Aprobar',
  'common.reject': 'Rechazar',
  'common.irreversibleAction': 'Acción irreversible',
  'common.actionNotification': 'Notificación de acción',
  'common.approvalWarning':
    'La aprobación iniciará una transacción en cadena para liberar los fondos de la bóveda. Esta acción no se puede deshacer.',
  'common.rejectionWarning':
    'El rechazo notificará al propietario de la bóveda para que revise y vuelva a enviar. Los fondos permanecerán bloqueados.',
  'common.reviewEvidence': 'Revisar evidencia',
  'common.viewSubmittedProof': 'Ver comprobante enviado',
  'common.verificationNotes': 'Notas de verificación',
  'common.rejectionReasonRequiredPlaceholder': 'El motivo del rechazo es obligatorio...',
  'common.optionalCommentsPlaceholder': 'Agrega comentarios opcionales para el propietario...',
  'common.notesRequiredForRejection': 'Las notas son obligatorias para rechazar.',
  'common.affectedValidations':
    'Esta acción afectará {count} validación.|Esta acción afectará {count} validaciones.',

  'status.active': 'Activa',
  'status.activeDescription': 'Esta bóveda está activa actualmente.',
  'status.pendingValidation': 'Pendiente de validación',
  'status.pendingValidationDescription': 'A la espera de la validación del verificador.',
  'status.completed': 'Completada',
  'status.completedDescription': 'Se han completado todos los hitos.',
  'status.failed': 'Fallida',
  'status.failedDescription': 'Esta operación falló.',
  'status.cancelled': 'Cancelada',
  'status.cancelledDescription': 'Esta bóveda fue cancelada.',
  'status.approved': 'Aprobada',
  'status.approvedDescription': 'Este hito fue aprobado.',
  'status.rejected': 'Rechazada',
  'status.rejectedDescription': 'Este hito fue rechazado.',
  'status.unknown': 'Desconocido',
  'status.unknownDescription': 'Estado no disponible.',

  'countdown.overdue': 'Vencido',
  'countdown.invalidDeadline': 'Fecha límite no válida',
  'countdown.deadlineAria': 'Fecha límite {date}. {countdown}',
  'countdown.dayUnit': 'día|días',
  'countdown.hourUnit': 'hora|horas',
  'countdown.minuteUnit': 'minuto|minutos',
  'countdown.daysHoursRemaining': 'Quedan {days} {dayUnit} y {hours} {hourUnit}',
  'countdown.hoursMinutesRemaining': 'Quedan {hours} {hourUnit} y {minutes} {minuteUnit}',
  'countdown.minutesRemaining': 'Quedan {minutes} {minuteUnit}',

  'pagination.ariaLabel': 'Paginación',
  'pagination.pageStatus': 'Página {currentPage} de {pageCount}',
  'pagination.previous': 'Anterior',
  'pagination.next': 'Siguiente',
  'pagination.goPreviousPage': 'Ir a la página anterior',
  'pagination.goNextPage': 'Ir a la página siguiente',
  'pagination.goToPage': 'Ir a la página {page}',
  'pagination.jumpToPage': 'Ir a la página',
  'pagination.go': 'Ir',
  'pagination.invalidPageRange': 'Introduce un número de página entre 1 y {pageCount}.',
  'pagination.totalItems': '{count} elemento en total|{count} elementos en total',

  // Layout — navigation & header
  'nav.skipToMain': 'Ir al contenido principal',
  'nav.brandAria': 'Inicio de Disciplr',
  'nav.mainAria': 'Navegación principal',
  'nav.openMenu': 'Abrir menú de navegación',
  'nav.home': 'Inicio',
  'nav.dashboard': 'Panel',
  'nav.vaults': 'Bóvedas',
  'nav.verifier': 'Verificador',
  'nav.analytics': 'Analíticas',
  'nav.docs': 'Documentación',
  'nav.help': 'Ayuda',
  'nav.transactions': 'Transacciones',
  'nav.createVault': 'Crear Bóveda',

  // Layout — footer
  'footer.github': 'GitHub',
  'footer.liveDemo': 'Demo en vivo',
  'footer.docs': 'Documentación',

  // Home page
  'home.hero.title': 'Bóvedas de Capital con Bloqueo Temporal en Stellar',
  'home.hero.subtitle':
    'Bóvedas de capital con bloqueo temporal en Stellar que se liberan al validar o se redirigen si fallan.',
  'home.hero.primaryCta': 'Crea tu primera bóveda',
  'home.hero.demoCta': 'Probar la cuenta demo',
  'home.hero.dashboardLink': 'Panel',
  'home.hero.myVaultsLink': 'Mis Bóvedas',
  'home.howItWorks.title': 'Cómo funciona',
  'home.howItWorks.step1.title': '1. Conecta tu billetera',
  'home.howItWorks.step1.body':
    'Vincula tu billetera Stellar de forma segura para comenzar.',
  'home.howItWorks.step2.title': '2. Crea una bóveda',
  'home.howItWorks.step2.body':
    'Deposita USDC y define tus hitos de cumplimiento.',
  'home.howItWorks.step3.title': '3. Cumple o redirige',
  'home.howItWorks.step3.body':
    'Los fondos se liberan al cumplir o se redirigen automáticamente.',
  'home.stellar.title': 'Construido sobre Stellar y Soroban',
  'home.stellar.whyStellarTitle': '¿Por qué Stellar?',
  'home.stellar.whyStellarBody':
    'Transacciones rápidas y de bajo costo permiten finanzas globales sin fronteras. Millones confían en Stellar para transferencias seguras.',
  'home.stellar.whySorobanTitle': '¿Por qué Soroban?',
  'home.stellar.whySorobanBody':
    'Los contratos inteligentes aportan programabilidad al dinero. Automatiza acuerdos financieros complejos con seguridad sólida.',
  'home.stellar.learnMoreSummary': 'Más información sobre Stellar y Soroban',
  'home.stellar.learnMoreBody':
    'Stellar es una red descentralizada para pagos transfronterizos rápidos y económicos. Soroban añade contratos inteligentes, ideal para finanzas programables como Disciplr.',
  'home.trust.title': 'Confiable y Seguro',
  'home.trust.audited': 'Contratos Inteligentes Auditados',
  'home.trust.nonCustodial': 'Sin Custodia',
  'home.trust.instantSettlements': 'Liquidaciones Instantáneas',
  'home.trust.footnote':
    'Disciplr aprovecha la infraestructura probada de Stellar, utilizada por organizaciones en todo el mundo para operaciones financieras seguras.',
  'home.finalCta.title': '¿Listo para asegurar tu futuro?',
  'home.finalCta.subtitle':
    'Únete a miles construyendo disciplina financiera imparable.',

  // Dashboard page
  'dashboard.title': 'Panel',
  'dashboard.subtitle': 'Resumen de tus bóvedas de un vistazo.',
  'dashboard.connectPrompt.title': 'Conecta tu billetera para ver tus bóvedas',
  'dashboard.connectPrompt.body':
    'Tus bóvedas, actividad y fechas límite aparecerán aquí cuando conectes una billetera.',
  'dashboard.connectPrompt.cta': 'Conectar billetera',
  'dashboard.summary.totalLocked': 'Total Bloqueado',
  'dashboard.summary.activeVaults': 'Bóvedas Activas',
  'dashboard.summary.pendingMilestones': 'Hitos Pendientes',
  'dashboard.summary.completionRate': 'Tasa de Cumplimiento',
  'dashboard.summary.allTime': 'histórico',
  'dashboard.actions.createVault': '+ Crear Bóveda',
  'dashboard.actions.viewAllVaults': 'Ver todas las bóvedas',
  'dashboard.actions.verifyMilestone': 'Verificar hito',
  'dashboard.atRisk.title': '⚠️ En Riesgo ({count})',
  'dashboard.atRisk.description':
    'Estas bóvedas necesitan atención inmediata: sus fechas límite están próximas o son críticas.',
  'dashboard.yourVaults.title': 'Tus bóvedas',
  'dashboard.yourVaults.viewAll': 'Ver todas →',
  'dashboard.yourVaults.loading': 'Cargando bóvedas…',
  'dashboard.yourVaults.error': 'No se pudieron cargar las bóvedas.',
  'dashboard.yourVaults.retry': 'Reintentar',
  'dashboard.yourVaults.emptyTitle': 'Aún no hay bóvedas',
  'dashboard.yourVaults.emptyBody':
    'Crea tu primera bóveda para empezar a bloquear capital.',
  'dashboard.yourVaults.emptyCta': 'Crear Bóveda',
  'dashboard.yourVaults.unverifiedCount':
    '{count} bóveda no se pudo verificar y no se muestra.|{count} bóvedas no se pudieron verificar y no se muestran.',
  'dashboard.recentActivity.title': 'Actividad Reciente',
  'dashboard.activity.created': 'Bóveda creada',
  'dashboard.activity.validated': 'Hito validado',
  'dashboard.activity.released': 'Fondos liberados',
  'dashboard.activity.redirected': 'Fondos redirigidos',
  'dashboard.activity.other': 'Actividad de la bóveda',
  'dashboard.successRate.title': 'Tasa de Éxito',
  'dashboard.successRate.lastSixMonths': 'Últimos 6 meses',

  // Vaults page
  'vaults.title': 'Bóvedas',
  'vaults.subtitle': 'Explora, sigue y gestiona bóvedas de bloqueo de capital.',
  'vaults.createCta': 'Crear Bóveda',
  'vaults.scope.all': 'Todas las bóvedas',
  'vaults.scope.mine': 'Creadas por mí',
  'vaults.scope.verifying': 'Verificando',
  'vaults.search.label': 'Buscar bóvedas',
  'vaults.search.placeholder': 'Buscar por nombre o id…',
  'vaults.search.ariaLabel': 'Buscar bóvedas por nombre o id',
  'vaults.sort.label': 'Ordenar:',
  'vaults.sort.ariaLabel': 'Ordenar bóvedas',
  'vaults.sort.newest': 'Más recientes primero',
  'vaults.sort.oldest': 'Más antiguas primero',
  'vaults.sort.deadlineSoonest': 'Fecha límite (más próxima)',
  'vaults.sort.deadlineLatest': 'Fecha límite (más lejana)',
  'vaults.sort.amountHighToLow': 'Monto (mayor a menor)',
  'vaults.sort.amountLowToHigh': 'Monto (menor a mayor)',
  'vaults.status.tablistAria': 'Filtrar bóvedas por estado',
  'vaults.status.all': 'Todas',
  'vaults.status.active': 'Activa',
  'vaults.status.pending_validation': 'Pendiente de validación',
  'vaults.status.completed': 'Completada',
  'vaults.status.failed': 'Fallida',
  'vaults.status.cancelled': 'Cancelada',
  'vaults.loading': 'Cargando bóvedas...',
  'vaults.retry': 'Reintentar',
  'vaults.empty.message': 'No se encontraron bóvedas que coincidan con tus filtros.',
  'vaults.empty.cta': 'Crear una nueva bóveda',
  'vaults.paginationAria': 'Paginación de bóvedas',

  // Create Vault — sections
  'createVault.sections.amountLabel': 'Monto (USDC)',
  'createVault.sections.amountExceedsBalance':
    'El monto supera tu saldo disponible de USDC ({balance}).',
  'createVault.sections.deadlineLabel': 'Fecha límite (fecha ISO)',
  'createVault.sections.successAddressLabel':
    'Destino de éxito (dirección Stellar)',
  'createVault.sections.failureAddressLabel':
    'Destino de fallo (dirección Stellar)',
  'createVault.sections.verifierAddressLabel': 'Dirección del verificador',
  'createVault.sections.milestonesHeading': 'Hitos',
  'createVault.sections.milestonesDescription':
    'Agrega cada punto de entrega con criterios de validación claros.',
  'createVault.sections.milestoneLegend': 'Hito {index}',
  'createVault.sections.milestoneTitleLabel': 'Título del hito {index}',
  'createVault.sections.milestoneTitlePlaceholder': 'Diseño aprobado',
  'createVault.sections.milestoneCriteriaLabel': 'Criterios del hito {index}',
  'createVault.sections.milestoneCriteriaPlaceholder':
    'Aprobación firmada por el verificador',
  'createVault.sections.moveUp': 'Subir',
  'createVault.sections.moveDown': 'Bajar',
  'createVault.sections.remove': 'Eliminar',
  'createVault.sections.removeMilestoneAria': 'Eliminar hito {index}',
  'createVault.sections.addMilestone': 'Agregar hito',

  // Create Vault — review
  'createVault.review.incompleteTitle': 'Detalles de la bóveda incompletos',
  'createVault.review.incompleteBody':
    'Faltan detalles requeridos de la bóveda. Vuelve atrás y completa el formulario.',
  'createVault.review.title': 'Revisar detalles de la bóveda',
  'createVault.review.description':
    'Confirma los detalles de la bóveda antes de crearla. Esta acción es irreversible una vez enviada.',
  'createVault.review.vaultName': 'Nombre de la bóveda',
  'createVault.review.amount': 'Monto (USDC)',
  'createVault.review.deadline': 'Fecha límite',
  'createVault.review.successDestination':
    'Destino de éxito (si tienes éxito, los fondos van a …)',
  'createVault.review.failureDestination':
    'Destino de fallo (si fallas, los fondos van a …)',
  'createVault.review.verifierAddress': 'Dirección del verificador',
  'createVault.review.milestones': 'Hitos',
  'createVault.review.serverRejected':
    'La creación de la bóveda fue rechazada. Revisa los mensajes del servidor y edita los detalles antes de intentarlo de nuevo.',
  'createVault.review.matchingVaultsAria': 'Bóvedas coincidentes',
  'createVault.review.offlineNotice':
    'Actualmente estás sin conexión. Las acciones están deshabilitadas hasta que te reconectes.',
  'createVault.review.unavailableNotice':
    'El servicio de Disciplr no está disponible actualmente. Las acciones están deshabilitadas.',
  'createVault.review.backToEdit': 'Volver a editar',
  'createVault.review.checking': 'Comprobando...',
  'createVault.review.submitting': 'Enviando...',
  'createVault.review.tryAgain': 'Intentar de nuevo',
  'createVault.review.statusUnknown': 'Estado desconocido',
  'createVault.review.confirmVault': 'Confirmar Bóveda',
  'createVault.review.checkAgain': 'Comprobar de nuevo',
  'createVault.review.field.verifier': 'Verificador',
  'createVault.review.field.amount': 'Monto',
  'createVault.review.field.deadline': 'Fecha límite',
  'createVault.review.field.successDestination': 'Destino de éxito',
  'createVault.review.field.failureDestination': 'Destino de fallo',
  'createVault.review.field.milestone': 'Hito',

  // Create Vault — evidence upload
  'createVault.evidence.defaultLabel': 'URL de evidencia',
  'createVault.evidence.invalidUrl':
    'Ingresa una URL de evidencia segura que comience con http:// o https://.',
  'createVault.evidence.hint':
    'Adjunta un enlace público http o https a la evidencia del hito.',
  'createVault.evidence.linkAccepted': 'Enlace de evidencia aceptado: {url}',
  'createVault.evidence.dropZoneAria':
    'Suelta el archivo de evidencia aquí o haz clic para explorar',
  'createVault.evidence.dropToAttach': 'Suelta el archivo para adjuntarlo',
  'createVault.evidence.fileAttached': 'Archivo adjunto: {name}',
  'createVault.evidence.dragAndDropPrefix': 'Arrastra y suelta un archivo aquí, o',
  'createVault.evidence.browse': 'explora',
  'createVault.evidence.acceptedTypes': 'Tipos aceptados: {types}',
  'createVault.evidence.maxSize': 'Tamaño máximo: {size} MB',
  'createVault.evidence.removeFile': 'Eliminar archivo',
  'createVault.evidence.attachEvidence': 'Adjuntar evidencia',
  'createVault.evidence.error.invalidType':
    'Tipo de archivo no aceptado. Tipos permitidos: {types}.',
  'createVault.evidence.error.tooLarge':
    'El archivo es demasiado grande ({fileMb} MB). El tamaño máximo permitido es {limitMb} MB.',
  'createVault.evidence.error.signatureMismatch':
    'El contenido del archivo no coincide con su tipo',
  'createVault.evidence.error.multipleFiles':
    'Solo se puede adjuntar un archivo a la vez.',

  // Create Vault — validation codes
  'createVault.validation.name.required': 'Ingresa un nombre para la bóveda.',
  'createVault.validation.name.controlCharacters':
    'El nombre de la bóveda no puede contener caracteres de control.',
  'createVault.validation.name.length':
    'El nombre de la bóveda debe tener entre {min} y {max} caracteres.',
  'createVault.validation.amount.invalid':
    'Ingresa un monto positivo de USDC con hasta 7 decimales.',
  'createVault.validation.deadline.inPast': 'Elige una fecha límite futura.',
  'createVault.validation.address.invalid':
    'Ingresa una clave pública de Stellar válida que comience con G o C.',
  'createVault.validation.address.contractNotSupported':
    'Ingresa una dirección de cuenta Stellar (comienza con G). Las direcciones de contrato aún no son compatibles.',
  'createVault.validation.failureAddress.sameAsSuccess':
    'El destino de fallo debe ser diferente al destino de éxito.',
  'createVault.validation.verifier.required':
    'Ingresa una dirección de verificador.',
  'createVault.validation.verifier.isCreator':
    'El verificador no puedes ser tú.',
  'createVault.validation.verifier.sameAsSuccess':
    'El verificador debe ser diferente al destino de éxito.',
  'createVault.validation.verifier.sameAsFailure':
    'El verificador debe ser diferente al destino de fallo.',
  'createVault.validation.milestones.required': 'Agrega al menos un hito.',
  'createVault.validation.milestone.title.required':
    'Ingresa un título para el hito.',
  'createVault.validation.milestone.title.unique':
    'Los títulos de los hitos deben ser únicos.',
  'createVault.validation.milestone.title.tooLong':
    'El título del hito debe tener {max} caracteres o menos.',
  'createVault.validation.milestone.criteria.required':
    'Ingresa los criterios del hito.',
  'createVault.validation.milestone.criteria.tooLong':
    'Los criterios del hito deben tener {max} caracteres o menos.',

  // Help Center & Help Article
  'help.eyebrow': 'Centro de ayuda',
  'help.title': 'Resuelve tus dudas rápidamente',
  'help.subtitle':
    'Explora guías y documentación técnica sobre configuración de bóvedas, solución de problemas de billeteras, flujos de verificación y mecánica de contratos inteligentes.',
  'help.search.placeholder': 'Buscar artículos de ayuda',
  'help.search.ariaLabel': 'Buscar artículos de ayuda',
  'help.search.submit': 'Buscar',
  'help.categories.heading': 'Explorar por categoría',
  'help.categories.openSearch': 'Ver resultados de búsqueda',
  'help.category.vaults': 'Bóvedas',
  'help.category.vaults.description':
    'Crea, gestiona y supervisa la actividad de tus bóvedas.',
  'help.category.wallets': 'Billeteras',
  'help.category.wallets.description':
    'Comprende los errores de red y la configuración de billeteras.',
  'help.category.verifier': 'Verificador',
  'help.category.verifier.description':
    'Revisa validaciones pendientes y aprobaciones.',
  'help.featured.heading': 'Artículos destacados',
  'help.openArticle': 'Abrir artículo',
  'help.openArticleArrow': 'Abrir artículo →',
  'help.search.resultsCount':
    '{count} resultado para “{query}”|{count} resultados para “{query}”',
  'help.search.backHome': 'Volver al inicio del Centro de ayuda',
  'help.search.emptyTitle':
    'No se encontraron artículos que coincidan con “{query}”',
  'help.search.emptyBody':
    'No pudimos encontrar artículos con todos tus términos de búsqueda. Revisa tu ortografía o explora una de estas categorías populares:',
  'help.support.heading': '¿Aún necesitas ayuda?',
  'help.support.liveChat.title': 'Chat en vivo',
  'help.support.liveChat.detail':
    'El soporte por chat en vivo no está disponible actualmente. Contáctanos por correo o Discord.',
  'help.support.liveChat.status': 'No disponible',
  'help.support.email.title': 'Correo electrónico',
  'help.support.community.title': 'Foro comunitario',
  'help.support.community.detail':
    'Únete al Discord de Disciplr y habla sobre configuración o solución de problemas.',
  'help.article.breadcrumbAria': 'Ruta de navegación',
  'help.article.updated': 'Actualizado {date}',
  'help.article.tocHeading': 'En esta página',
  'help.article.englishOnly': 'Este artículo solo está disponible en inglés.',
  'help.article.dismissNote': 'Cerrar aviso',
  'help.article.helpfulQuestion': '¿Te resultó útil este artículo?',
  'help.article.helpfulYes': 'Sí',
  'help.article.helpfulNo': 'No',
  'help.article.feedbackThanks': '¡Gracias por tus comentarios!',
  'help.article.relatedHeading': 'Artículos relacionados',
  'help.article.backToHelp': '← Volver al Centro de ayuda',

  // Not Found page
  'notFound.title': 'Página no encontrada',
  'notFound.body':
    'La página que buscas no existe o ha sido movida. Volvamos a encaminarte.',
  'notFound.didYouMean': 'Quizás quisiste decir',
  'notFound.suggestedPagesAria': 'Páginas sugeridas',
  'notFound.goHome': 'Ir al inicio',
  'notFound.goBack': 'Volver',
  'notFound.popularPages': 'Páginas populares',
  'notFound.route.verifierQueue': 'Validaciones pendientes',
  'notFound.route.verifierHistory': 'Historial de validaciones',
  'notFound.route.helpSearch': 'Búsqueda de ayuda',
  'notFound.route.notifications': 'Notificaciones',
  'notFound.route.notificationSettings': 'Configuración de notificaciones',

  // Privacy
  'nav.privacy': 'Privacidad',
  'privacy.title': 'Privacidad y datos',
  'privacy.subtitle': 'Descarga tus datos o elimina tu cuenta de Disciplr.',
  'privacy.download.title': 'Descargar mis datos',
  'privacy.download.body': 'Obtén una copia de tus datos de bóvedas de Disciplr como archivo JSON.',
  'privacy.download.action': 'Descargar mis datos',
  'privacy.download.loading': 'Preparando exportación...',
  'privacy.download.success': 'Se descargó tu exportación de datos.',
  'privacy.download.error': 'No se pudieron descargar tus datos. Inténtalo de nuevo.',
  'privacy.delete.title': 'Eliminar mi cuenta',
  'privacy.delete.body': 'Esto elimina permanentemente los datos de tu cuenta de Disciplr. Los datos locales de la cartera en este dispositivo también se borrarán.',
  'privacy.delete.confirmLabel': 'Escribe {address} para confirmar',
  'privacy.delete.confirmPlaceholder': 'Dirección de cartera truncada',
  'privacy.delete.action': 'Eliminar mi cuenta',
  'privacy.delete.loading': 'Eliminando cuenta...',
  'privacy.delete.success': 'Tu cuenta fue eliminada y se borraron los datos locales.',
  'privacy.delete.error': 'No se pudo eliminar tu cuenta. Inténtalo de nuevo.',
  'privacy.clearLocal.title': 'Borrar solo datos locales',
  'privacy.clearLocal.body': 'Elimina borradores, notificaciones, notas, plantillas y recientes asociados a la cartera solo en este navegador.',
  'privacy.clearLocal.action': 'Borrar datos locales',
  'privacy.clearLocal.success': 'Se borraron los datos locales de la cartera.',
  'privacy.rateLimited': 'Demasiadas solicitudes. Inténtalo de nuevo en {seconds}s.',
  'privacy.noWallet': 'Conecta una cartera para gestionar tus datos de privacidad.',

  // Docs page
  'docs.title': 'Documentación',
  'docs.intro':
    'Disciplr convierte un compromiso en una bóveda: bloquea USDC vinculados a hitos, deja que un verificador confirme el progreso y los fondos se liberan a tu destino de éxito o se redirigen a un destino de fallo que elegiste de antemano.',
  'docs.howItWorks.title': 'Cómo funciona',
  'docs.howItWorks.connect':
    '<b>Conecta</b> una billetera Freighter en la testnet de Stellar o elige la <i>cuenta demo</i> integrada (no necesitas billetera).',
  'docs.howItWorks.create':
    '<b>Crea una bóveda</b> en <createLink>Crear Bóveda</createLink>: monto, fecha límite, hitos y las direcciones de destino de éxito y de fallo.',
  'docs.howItWorks.validate':
    '<b>Valida los hitos</b> desde la página de la bóveda. Cuando todos los hitos están validados, la bóveda se completa y los fondos se liberan a la dirección de éxito.',
  'docs.howItWorks.cancel':
    '<b>Cancela o incumple</b> el compromiso y los fondos se redirigen a la dirección de fallo.',
  'docs.pages.title': 'Páginas',
  'docs.pages.dashboard':
    '<dashboardLink>Panel</dashboardLink>: totales, próximas fechas límite, bóvedas en riesgo y actividad reciente.',
  'docs.pages.vaults':
    '<vaultsLink>Bóvedas</vaultsLink>: todas las bóvedas con filtros por estado. Abre una para ver sus hitos, cronología y acciones.',
  'docs.pages.transactions':
    '<transactionsLink>Transacciones</transactionsLink>: eventos de creación, validación, liberación y redirección.',
  'docs.pages.verifier':
    '<verifierLink>Verificador</verifierLink>: cola e historial para quienes validan los hitos de otras personas.',
  'docs.pages.analytics':
    '<analyticsLink>Analíticas</analyticsLink>: gráficos de todas las bóvedas. <helpLink>Ayuda</helpLink>: preguntas frecuentes y búsqueda.',
  'docs.api.title': 'API',
  'docs.api.body':
    'La aplicación se comunica con la API pública de Disciplr ({envVar}). Explórala en {apiUrl} o descarga la <specLink>especificación OpenAPI</specLink>.',
  'docs.runLocally.title': 'Ejecutar en local',
  'docs.runLocally.offline':
    'Sin {envVar}, la aplicación funciona sin conexión con datos de ejemplo incluidos.',
  'docs.demo.title': 'Limitaciones de la demo',
  'docs.demo.body':
    'Este despliegue es una demo en testnet. La API simula la liquidación de las bóvedas (no se mueven fondos reales) y la cuenta demo te convierte en tu propio verificador para que puedas recorrer todo el flujo por tu cuenta.',
  'docs.copy.api': 'Copiar comandos de ejemplo de la API',
  'docs.copy.setup': 'Copiar comando de configuración',
  'docs.copy.copied': 'Copiado',
  'docs.copy.failed':
    'No se pudo copiar. Selecciona el texto y cópialo manualmente.',

  // Analytics page
  'analytics.title': 'Analíticas',
  'analytics.subtitle': 'Sigue el rendimiento de tus bóvedas y tus patrones de responsabilidad.',
  'analytics.loadError': 'No se pudieron cargar los datos de analíticas. Inténtalo de nuevo.',
  'analytics.retry': 'Reintentar',
  'analytics.period.7d': '7d',
  'analytics.period.30d': '30d',
  'analytics.period.90d': '90d',
  'analytics.period.1y': '1a',
  'analytics.period.all': 'Todo',
  'analytics.chart.thisPeriod': 'Este Periodo %',
  'analytics.chart.failed': 'Fallidos %',
  'analytics.chart.prevPeriodPercent': 'Periodo Anterior %',
  'analytics.chart.usdcLocked': 'USDC Bloqueado',
  'analytics.chart.prevPeriod': 'Periodo Anterior',
  'analytics.chart.milestonesCompleted': 'Hitos Completados',
  'analytics.kpi.title': 'Métricas Clave',
  'analytics.kpi.totalCapital': 'Total de Capital Bloqueado',
  'analytics.kpi.successRate': 'Tasa de Éxito',
  'analytics.kpi.totalMilestones': 'Total de Hitos',
  'analytics.kpi.usdc': 'USDC',
  'analytics.kpi.average': 'Promedio',
  'analytics.kpi.allTime': 'Histórico',
  'analytics.kpi.vsPrev': '{value} vs anterior',
  'analytics.performance.title': 'Gráficos de Rendimiento',
  'analytics.performance.comparing': 'Comparando con el periodo anterior',
  'analytics.charts.emptyWithPeriod': 'No hay datos para este periodo ({period}).',
  'analytics.charts.empty': 'No hay datos para este periodo.',
  'analytics.charts.successTitle': 'Tasa de Éxito en el Tiempo',
  'analytics.charts.capitalTitle': 'Capital Bloqueado en el Tiempo',
  'analytics.charts.milestoneTitle': 'Tendencia de Cumplimiento de Hitos',
  'analytics.charts.successSummary':
    'Gráfico de líneas que resume los porcentajes de éxito y fallo para el periodo seleccionado ({period}).',
  'analytics.charts.successSummaryComparison':
    'Se incluye la tasa de éxito del periodo anterior para comparar.',
  'analytics.charts.capitalSummary':
    'Gráfico de áreas que muestra el capital USDC bloqueado durante el periodo seleccionado ({period}).',
  'analytics.charts.capitalSummaryComparison':
    'El capital del periodo anterior se muestra como área de comparación.',
  'analytics.charts.milestoneSummary':
    'Gráfico de barras que muestra los hitos completados en cada punto del periodo seleccionado ({period}).',
  'analytics.charts.vaultStatus.completed': 'Completada',
  'analytics.charts.vaultStatus.active': 'Activa',
  'analytics.charts.vaultStatus.failed': 'Fallida',
  'analytics.charts.vaultStatus.cancelled': 'Cancelada',
  'analytics.vaultAnalytics.title': 'Analíticas de Bóvedas',
  'analytics.vaultAnalytics.avgDuration': 'Duración Promedio de Bóveda',
  'analytics.vaultAnalytics.avgAmount': 'Monto Promedio de Bóveda',
  'analytics.vaultAnalytics.daysValue': '{count} días',
  'analytics.vaultAnalytics.amountValue': '{amount} USDC',
  'analytics.vaultAnalytics.byStatus': 'Bóvedas por Estado',
  'analytics.vaultAnalytics.byStatusSummary':
    'Gráfico de anillo que resume la distribución actual de estados de las bóvedas.',
  'analytics.vaultAnalytics.statsTitle': 'Estadísticas de Bóvedas',
  'analytics.vaultAnalytics.commonMilestones': 'Tipos de Hitos Más Comunes',
  'analytics.vaultAnalytics.milestoneTypes.dailyExercise': 'Ejercicio Diario',
  'analytics.vaultAnalytics.milestoneTypes.studyGoal': 'Meta de Estudio',
  'analytics.vaultAnalytics.milestoneTypes.noSpending': 'Sin Gastos',
  'analytics.vaultAnalytics.milestoneTypes.reading': 'Lectura',
  'analytics.vaultAnalytics.milestoneTypes.sleepSchedule': 'Horario de Sueño',
  'analytics.behavioral.title': 'Análisis de Comportamiento',
  'analytics.behavioral.currentStreak': 'Racha Actual',
  'analytics.behavioral.currentStreakCaption': 'éxitos consecutivos 🔥',
  'analytics.behavioral.bestPeriod': 'Mejor Periodo',
  'analytics.behavioral.bestPeriodRate': '{rate} de tasa de éxito',
  'analytics.behavioral.noData': 'Aún no hay datos',
  'analytics.behavioral.quarterQ1': 'T1',
  'analytics.behavioral.needsWork': 'Necesita Mejora',
  'analytics.behavioral.needsWorkCaption': '3 bóvedas fallidas ene–mar',
  'analytics.behavioral.score': 'Puntuación de Responsabilidad',
  'analytics.behavioral.scoreCaption': 'de 100 · Top 15%',
  'analytics.capitalFlow.title': 'Flujo de Capital',
  'analytics.capitalFlow.released': 'Liberado al Éxito',
  'analytics.capitalFlow.releasedCaption': 'Pagado a {count} direcciones de éxito',
  'analytics.capitalFlow.redirected': 'Redirigido por Fallo',
  'analytics.capitalFlow.redirectedCaption': 'Enviado a {count} destinos de fallo',
  'analytics.capitalFlow.feeSummary': 'Resumen de Comisiones',
  'analytics.capitalFlow.feeCaption': '{percent} de comisión de plataforma en todas las bóvedas',
  'analytics.benchmark.title': 'Comparativa — Tú vs Promedio de la Plataforma',
  'analytics.benchmark.you': 'Tú',
  'analytics.benchmark.platformAvg': 'Promedio de la plataforma',
  'analytics.benchmark.youValue': '{direction} Tú: {value}',
  'analytics.benchmark.unitDays': 'd',
  'analytics.benchmark.metrics.successRate': 'Tasa de Éxito',
  'analytics.benchmark.metrics.avgDuration': 'Duración Prom.',
  'analytics.benchmark.metrics.streak': 'Racha',
  'analytics.benchmark.metrics.milestonesPerMonth': 'Hitos/mes',
  'analytics.goals.title': 'Definición y Seguimiento de Metas',
  'analytics.goals.subtitle': 'Define tus objetivos para este periodo',
  'analytics.goals.targetRateLabel': 'Tasa de Éxito Objetivo (%)',
  'analytics.goals.targetRateAria': 'Tasa de éxito objetivo',
  'analytics.goals.current': 'Actual: {value}',
  'analytics.goals.goal': 'Meta: {value}',
  'analytics.goals.achieved': '✓ ¡Meta alcanzada!',
  'analytics.goals.toGo': '{value} por lograr',
  'analytics.goals.targetCapitalLabel': 'Capital Bloqueado Objetivo (USDC)',
  'analytics.goals.targetCapitalAria': 'Capital bloqueado objetivo',
  'analytics.goals.quickInsights': 'Consejos Rápidos',
  'analytics.goals.tip.outperform': 'Superas al 85% de los usuarios',
  'analytics.goals.tip.streak': 'Mantén tu racha de 5 bóvedas',
  'analytics.goals.tip.bestMonth': 'El mejor mes fue junio (92%)',
  'analytics.team.title': 'Analíticas de Equipo y Organización',
  'analytics.team.enterpriseBadge': 'EMPRESA',
  'analytics.team.bannerTitle': 'Desbloquea Analíticas de Equipo con Enterprise',
  'analytics.team.bannerText':
    'Monitorea el rendimiento de responsabilidad de toda tu organización, compara miembros y exporta informes de todo el equipo.',
  'analytics.team.upgrade': 'Mejorar a Enterprise',
  'analytics.team.lockTitle': 'Función Enterprise',
  'analytics.team.lockText': 'Mejora para ver los datos del equipo',
  'analytics.team.members': 'Miembros del Equipo',
  'analytics.team.vaultsCount': '{count} bóveda|{count} bóvedas',
  'analytics.team.successChart': 'Tasa de Éxito del Equipo',
  'analytics.team.successChartSummary':
    'Gráfico de barras de vista previa bloqueada que muestra tasas de éxito de ejemplo de los miembros del equipo.',
  'analytics.team.orgSummary': 'Resumen de la Organización',
  'analytics.team.totalMembers': 'Total de Miembros',
  'analytics.team.teamSuccessRate': 'Tasa de Éxito del Equipo',
  'analytics.team.totalCapital': 'Total de Capital Bloqueado',
  'analytics.team.activeVaults': 'Bóvedas Activas',
  'analytics.team.topPerformer': 'Mejor Rendimiento',
  'analytics.team.topPerformerValue': '{name} ({rate})',
  'analytics.range.custom': 'Personalizado:',
  'analytics.range.startAria': 'Fecha de inicio del rango personalizado',
  'analytics.range.endAria': 'Fecha de fin del rango personalizado',
  'analytics.range.clear': '✕ Limpiar',
  'analytics.range.clearAria': 'Limpiar rango de fechas personalizado',
  'analytics.range.compare': 'Comparar Periodos',
  'analytics.range.movingAvg': 'Promedio Móvil',
  'analytics.range.movingAvgTitle':
    'Alternar superposición de promedio móvil de {count} puntos en el gráfico de Tasa de Éxito',
  'analytics.range.errorValidDates': 'Ingresa fechas de inicio y fin válidas.',
  'analytics.range.errorOrder': 'La fecha de inicio debe ser anterior o igual a la fecha de fin.',
  'analytics.export.csv': 'CSV',
  'analytics.export.pdf': 'Informe PDF',
  'analytics.export.loading': 'Cargando...',
  'analytics.pdf.title': 'Informe de Analíticas de Disciplr',
  'analytics.pdf.periodGenerated': 'Periodo: {range}   •   Generado: {date}',
  'analytics.pdf.keyMetrics': 'Métricas Clave',
  'analytics.pdf.totalCapitalLocked': 'Total de Capital Bloqueado',
  'analytics.pdf.successRate': 'Tasa de Éxito',
  'analytics.pdf.totalMilestones': 'Total de Hitos',
  'analytics.pdf.periodLabel': 'Periodo',
  'analytics.pdf.vsPrevCapital': 'vs Periodo Anterior (Capital)',
  'analytics.pdf.vsPrevSuccess': 'vs Periodo Anterior (Éxito)',
  'analytics.pdf.noPriorData': 'Sin datos previos',
  'analytics.pdf.performanceData': 'Datos de Rendimiento',
  'analytics.pdf.colPeriod': 'PERIODO',
  'analytics.pdf.colSuccess': 'ÉXITO %',
  'analytics.pdf.colFailed': 'FALLO %',
  'analytics.pdf.colCapital': 'CAPITAL (USDC)',
  'analytics.pdf.colMilestones': 'HITOS',
  'analytics.pdf.capitalFlowSummary': 'Resumen de Flujo de Capital',
  'analytics.pdf.flowReleased': 'Liberado a Destinos de Éxito',
  'analytics.pdf.flowRedirected': 'Redirigido por Fallo',
  'analytics.pdf.flowFee': 'Comisión de Plataforma (1%)',
  'analytics.pdf.footer': 'Generado por Disciplr — Responsabilidad en Stellar',
  'analytics.pdf.page': 'Página 1 de 1',

  // Status banners
  'banner.connectivity.offline':
    'Estás sin conexión. Revisa tu conexión a internet.',
  'banner.connectivity.apiDown':
    'El servicio de Disciplr no está disponible, reintentando…',
  'banner.connectivity.since': ' · desde {time}',
  'banner.connectivity.retry': 'Reintentar ahora',
  'banner.connectivity.retrying': 'Reintentando…',

  'banner.networkMismatch.title': 'Red de billetera incorrecta.',
  'banner.networkMismatch.body':
    'Freighter está en {actual}, pero Disciplr espera {expected}. Cambia Freighter antes de crear o validar bóvedas.',
  'banner.networkMismatch.switchAria': 'Cambiar la red de Freighter',
  'banner.networkMismatch.switchCta': 'Cambiar red',
  'banner.networkMismatch.dismissAria':
    'Descartar advertencia de red incorrecta',

  'banner.trustline.prefix':
    'Tu billetera no tiene una trustline de USDC. Para recibir USDC, agrega una trustline a',
  'banner.trustline.suffix':
    'usando Stellar Laboratory o tu aplicación de billetera.',
  'banner.trustline.dismissAria': 'Descartar aviso de trustline',

  'banner.networkFooter.ariaLabel': 'Información de la red',
  'banner.networkFooter.networkAria': 'Red: {network}',
  'banner.networkFooter.contractAria': 'Dirección del contrato: {address}',
  'banner.networkFooter.explorerAria':
    'Ver contrato {address} en el explorador de Stellar {network}',
  'banner.networkFooter.viewOnExplorer': 'Ver en el Explorador ↗',

  // Error boundary fallback
  'error.badge': 'Error 500',
  'error.title': 'Algo salió mal',
  'error.body':
    'No pudimos completar esa solicitud. Inténtalo de nuevo o contacta a soporte con el ID de referencia a continuación.',
  'error.referenceIdLabel': 'ID de referencia',
  'error.referenceUnavailable': 'No disponible',
  'error.tryAgain': 'Intentar de nuevo',
  'error.refresh': 'Actualizar',
  'error.contactSupport': 'Contactar a soporte',

  // Notifications — settings, bell, and message panel
  'notifications.settings.title': 'Configuración de notificaciones',
  'notifications.settings.email': 'Notificación por correo',
  'notifications.settings.push': 'Notificación push',
  'notifications.settings.pushUnsupported':
    'Este navegador no admite notificaciones de escritorio, por lo que la entrega push no está disponible.',
  'notifications.settings.pushBlocked':
    'Las notificaciones de escritorio están bloqueadas para este sitio. Permítelas en la configuración del sitio de tu navegador y vuelve a activar la notificación push.',
  'notifications.settings.frequencyLabel': 'Frecuencia de notificaciones',
  'notifications.settings.frequencyNotSet': 'Sin configurar',
  'notifications.settings.frequencyOccurrence': 'Por evento',
  'notifications.settings.frequencyDaily': 'Diaria',
  'notifications.settings.frequencyWeekly': 'Semanal',
  'notifications.settings.frequencyNever': 'Nunca',
  'notifications.settings.quietHours': 'Horas de silencio',
  'notifications.settings.enableQuietHours': 'Activar horas de silencio',
  'notifications.settings.quietHoursActiveNow': 'Horas de silencio activas ahora',
  'notifications.settings.quietHoursInactive': 'Horas de silencio inactivas',
  'notifications.settings.quietHoursStart': 'Inicio de horas de silencio',
  'notifications.settings.quietHoursEnd': 'Fin de horas de silencio',
  'notifications.settings.quietHoursInvalid':
    'Las horas de inicio y fin deben ser diferentes.',
  'notifications.settings.reset': 'Restablecer preferencias',
  'notifications.settings.vaultTitle': 'Notificaciones de bóvedas',
  'notifications.settings.vaultsLoading': 'Cargando bóvedas...',
  'notifications.settings.vaultsError': 'No se pudieron cargar las bóvedas.',
  'notifications.settings.vaultsEmpty': 'No se encontraron bóvedas.',
  'notifications.settings.vaultToggle': 'Notificaciones de {name}',
  'notifications.bell.ariaLabel':
    'Notificaciones, {count} notificación sin leer|Notificaciones, {count} notificaciones sin leer',
  'notifications.message.untitled': 'Notificación sin título',
  'notifications.message.new': 'Nueva',
  'notifications.message.delete': 'Eliminar',
  'notifications.message.close': 'Cerrar mensaje',
  'notifications.message.typeFallback': 'Notificación',
  'notifications.message.type.vaultCreated': 'Bóveda creada correctamente',
  'notifications.message.type.milestoneValidated': 'Hito validado',
  'notifications.message.type.vaultDeadlineApproaching':
    'Fecha límite de bóveda próxima',
  'notifications.message.type.fundsReleased': 'Fondos liberados',
  'notifications.message.type.fundsRedirected': 'Fondos redirigidos',
  'notifications.message.type.verificationRequested': 'Verificación solicitada',
  'notifications.message.type.systemAnnouncement': 'Anuncio del sistema',
};
