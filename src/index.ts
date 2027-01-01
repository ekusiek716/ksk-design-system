// =============================================================
// KSK Design System — Public API
// =============================================================

// ─── UI Components ───
export { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "./components/ui/accordion"
export { Alert, AlertTitle, AlertDescription } from "./components/ui/alert"
export type { AlertVariant, AlertLive } from "./components/ui/alert"
export {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogPortal,
  AlertDialogOverlay,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
} from "./components/ui/alert-dialog"
export { Avatar, AvatarImage, AvatarFallback } from "./components/ui/avatar"
export type { AvatarProps, AvatarSize } from "./components/ui/avatar"
export { Badge, badgeVariants } from "./components/ui/badge"
export { Breadcrumb, BreadcrumbList, BreadcrumbItem, BreadcrumbLink, BreadcrumbPage, BreadcrumbSeparator, BreadcrumbEllipsis } from "./components/ui/breadcrumb"
export type { BreadcrumbLinkProps } from "./components/ui/breadcrumb"
export { Button, buttonVariants } from "./components/ui/button"
export { Card, CardHeader, CardTitle, CardDescription, CardAction, CardContent, CardFooter } from "./components/ui/card"
export { Checkbox } from "./components/ui/checkbox"
export { CheckboxCardGroup, CheckboxCardItem } from "./components/ui/checkbox-card"
export { CheckboxGroup, CheckboxGroupItem } from "./components/ui/checkbox-group"
export type { CheckboxGroupProps } from "./components/ui/checkbox-group"
export { CheckboxField } from "./components/ui/checkbox-field"
export type { CheckboxFieldProps } from "./components/ui/checkbox-field"
export { Collapsible, CollapsibleTrigger, CollapsibleContent } from "./components/ui/collapsible"
export { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogOverlay, DialogPortal, DialogTitle, DialogTrigger } from "./components/ui/dialog"
export type { DialogCenterFrom, DialogContentProps, DialogHeaderProps, DialogOverlayProps, DialogTitleProps, DialogSize } from "./components/ui/dialog"
// #341: 見出しの役割（level）。値の正本は contracts/composition.json の textHierarchy。
export type { TitleLevel } from "./lib/title-level"
export {
  Form,
  FormField as RhfFormField,
  FormItem,
  FormLabel,
  FormControl,
  FormDescription,
  FormMessage,
  useFormField,
} from "./components/ui/form"
export {
  DropdownMenu,
  DropdownMenuPortal,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
} from "./components/ui/dropdown-menu"
export { HoverCard, HoverCardTrigger, HoverCardContent } from "./components/ui/hover-card"
export { Input } from "./components/ui/input"
export type { FieldTargetSize, FieldVariant } from "./lib/server-variants/inline-field"
export type { InputProps } from "./components/ui/input"
export { CommitInput } from "./components/ui/commit-input"
export type { CommitInputProps } from "./components/ui/commit-input"
export { Calendar } from "./components/ui/calendar"
export type { CalendarProps } from "./components/ui/calendar"
export { DatePicker, DateRangePicker } from "./components/ui/date-picker"
export type { DatePickerProps, DateRangePickerProps } from "./components/ui/date-picker"
export { DateField } from "./components/ui/date-field"
export type { DateFieldProps } from "./components/ui/date-field"
export { TimePicker } from "./components/ui/time-picker"
export type { TimePickerProps } from "./components/ui/time-picker"
export { DateTimePicker } from "./components/ui/date-time-picker"
export type { DateTimePickerProps } from "./components/ui/date-time-picker"
export { Combobox } from "./components/ui/combobox"
export type { ComboboxProps, ComboboxOption } from "./components/ui/combobox"
export { MultiSelect } from "./components/ui/multi-select"
export type { MultiSelectProps, MultiSelectOption } from "./components/ui/multi-select"
export { Label } from "./components/ui/label"
export { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious, PaginationEllipsis } from "./components/ui/pagination"
export type { PaginationLinkProps } from "./components/ui/pagination"
export {
  checkImageDimensions,
  readImageDimensions,
  validateImageDimensions,
  isAbortError,
  ImageReadError,
} from "./lib/image-dimensions"
export type { ImageDimensionRule, ImageDimensionIssue, ImageSize } from "./lib/image-dimensions"
export { buildPageItems } from "./lib/build-page-items"
export type { PaginationPageItem } from "./lib/build-page-items"
export { Popover, PopoverTrigger, PopoverContent, PopoverAnchor } from "./components/ui/popover"
export { PortalContainerProvider, usePortalContainer } from "./components/ui/portal-container"
export type { PortalContainer, PortalContainerProviderProps } from "./components/ui/portal-container"
export { KskLabelsProvider, useKskLabels, useKskLocale, KSK_DEFAULT_LABELS } from "./components/ui/ksk-labels"
export type { KskLabels, KskLabelsProviderProps, KskLocale, ResolvedKskLabels } from "./components/ui/ksk-labels"
export { Progress } from "./components/ui/progress"
export type { ProgressAutoColorConfig, ProgressDuration, ProgressProps, ProgressVariant } from "./components/ui/progress"
export { RadioGroup, RadioGroupItem, type RadioGroupVariant } from "./components/ui/radio-group"
export { ScrollArea, ScrollBar } from "./components/ui/scroll-area"
export { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from "./components/ui/select"
export { Separator } from "./components/ui/separator"
export { Sheet, SheetTrigger, SheetClose, SheetContent, SheetHeader, SheetFooter, SheetTitle, SheetDescription, SheetDragIndicator } from "./components/ui/sheet"
export type { SheetProps, SheetContentProps, SheetTitleProps, SnapPoint } from "./components/ui/sheet"
export { Skeleton, SkeletonText } from "./components/ui/skeleton"
export type { SkeletonProps, SkeletonTextProps } from "./components/ui/skeleton"
export { ListSkeleton, GridSkeleton } from "./components/patterns/list-skeletons"
export type { ListSkeletonProps, GridSkeletonProps } from "./components/patterns/list-skeletons"
export { Slider } from "./components/ui/slider"
export { Spinner } from "./components/ui/spinner"
export { EmojiIcon } from "./components/ui/emoji-icon"
export type { EmojiIconProps, EmojiIconSize } from "./components/ui/emoji-icon"
export { Highlight, splitHighlight } from "./components/ui/highlight"
export type { HighlightProps } from "./components/ui/highlight"
export { ErrorBoundary } from "./components/ui/error-boundary"
export type { ErrorBoundaryProps } from "./components/ui/error-boundary"
export type { SpinnerProps } from "./components/ui/spinner"
export { Switch } from "./components/ui/switch"
export { Tabs, TabsList, TabsTrigger, TabsContent } from "./components/ui/tabs"
export { Textarea } from "./components/ui/textarea"
export type { TextareaProps } from "./components/ui/textarea"
export { AutoGrowTextarea } from "./components/ui/auto-grow-textarea"
export type { AutoGrowTextareaDensity, AutoGrowTextareaProps } from "./components/ui/auto-grow-textarea"
export { CommitTextarea } from "./components/ui/commit-textarea"
export type { CommitTextareaProps } from "./components/ui/commit-textarea"
export { CommitAutoGrowTextarea } from "./components/ui/commit-auto-grow-textarea"
export type { CommitAutoGrowTextareaProps } from "./components/ui/commit-auto-grow-textarea"
export { useCommitDraft } from "./components/ui/use-commit-draft"
export { useDynamicListFocus } from "./components/ui/use-dynamic-list-focus"
export { useBfcacheRestore } from "./components/ui/use-bfcache-restore"
export { useUnsavedChangesGuard } from "./components/ui/use-unsaved-changes-guard"
export type { UseUnsavedChangesGuardOptions, UnsavedChangesGuard, UnsavedChangesDialogProps } from "./components/ui/use-unsaved-changes-guard"
export { useDragScroll } from "./components/ui/use-drag-scroll"
export type { UseDragScrollOptions } from "./components/ui/use-drag-scroll"
export type {
  UseDynamicListFocusOptions,
  UseDynamicListFocusResult,
  DynamicListFocusTarget,
  DynamicListStatusProps,
} from "./components/ui/use-dynamic-list-focus"
export type { UseCommitDraftResult } from "./components/ui/use-commit-draft"
export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "./components/ui/tooltip"
export { ProgressRing } from "./components/ui/progress-ring"
export type {
  ProgressRingProps,
  ProgressRingTone,
  ProgressRingLineCap,
} from "./components/ui/progress-ring"
export { NumberInput } from "./components/ui/number-input"
export type { NumberInputProps } from "./components/ui/number-input"
export { CodeInput } from "./components/ui/code-input"
export type { CodeInputProps, CodeInputPattern, CodeInputVariant } from "./components/ui/code-input"
export { PillToggle } from "./components/ui/pill-toggle"
export type { PillToggleProps, PillToggleOption } from "./components/ui/pill-toggle"
export { StarRating } from "./components/ui/star-rating"
export type { StarRatingProps } from "./components/ui/star-rating"
export { CountdownTimer } from "./components/ui/countdown-timer"
export type { CountdownTimerProps } from "./components/ui/countdown-timer"
export { SubNav } from "./components/ui/sub-nav"
export type { SubNavProps, SubNavItem } from "./components/ui/sub-nav"
export { SectionNav } from "./components/ui/section-nav"
export type { SectionNavProps, SectionNavItem } from "./components/ui/section-nav"
export { IconBadge, iconBadgeVariants } from "./components/ui/icon-badge"
export type { IconBadgeProps } from "./components/ui/icon-badge"
// iconsax に "i" のグリフが無いため DS 自前で持つ情報アイコン（詳細は実装の JSDoc）
export { InfoCircleIcon } from "./components/icons/info-circle"
export type { InfoCircleIconProps } from "./components/icons/info-circle"
export { CoachMark } from "./components/ui/coach-mark"
export type { CoachMarkProps, CoachMarkPlacement, CoachMarkVariant } from "./components/ui/coach-mark"
export { CoachMarkOverlay, isCoachCompleted, markCoachCompleted, resetCoach } from "./components/patterns/coach-mark-overlay"
export type { CoachMarkOverlayProps, CoachStep } from "./components/patterns/coach-mark-overlay"
export { CookieConsent, isCookieDecided } from "./components/patterns/cookie-consent"
export type { CookieConsentProps, CookieConsentChoice } from "./components/patterns/cookie-consent"
export { SocialIcon, SOCIAL_ICON_PLATFORMS, SOCIAL_ICON_LABELS } from "./components/ui/social-icon"
export type { SocialIconProps, SocialIconTone } from "./components/ui/social-icon"
export { SocialLoginButton } from "./components/ui/social-login-button"
export type { SocialLoginButtonProps, SocialProvider } from "./components/ui/social-login-button"
export { ImageGallery } from "./components/ui/image-gallery"
export type { ImageGalleryProps, GalleryImage } from "./components/ui/image-gallery"
export { NavigationBar } from "./components/ui/navigation-bar"
export type { NavigationBarProps } from "./components/ui/navigation-bar"

// ─── Pattern Components ───
export { AppHeader } from "./components/patterns/app-header"
export type { AppHeaderProps, AppHeaderNavItem, AppHeaderNavRender } from "./components/patterns/app-header"
export { TagInput } from "./components/patterns/tag-input"
export type { TagInputProps } from "./components/patterns/tag-input"
export { SwipeRow } from "./components/patterns/swipe-row"
export type { SwipeRowProps, SwipeAction } from "./components/patterns/swipe-row"
export { ConfirmDialog, ConfirmDialogProvider, useConfirm } from "./components/patterns/confirm-dialog"
export type { ConfirmDialogProps, ConfirmDialogProviderProps, ConfirmOptions, ConfirmFn } from "./components/patterns/confirm-dialog"
export {
  AUTO_PROMPT_SUPPRESSION_EVENT,
  AutoPrompt,
  PromptCoordinatorProvider,
  isAutoPromptSuppressed,
  suppressAutoPrompts,
  usePromptCoordinator,
  usePromptSlot,
} from "./components/patterns/prompt-coordinator"
export type {
  AutoPromptProps,
  AutoPromptRenderProps,
  PromptCoordinatorProviderProps,
  PromptCoordinatorSnapshot,
  PromptSlot,
  PromptSlotOptions,
  PromptSlotStatus,
} from "./components/patterns/prompt-coordinator"
export { Celebration } from "./components/patterns/celebration"
export type { CelebrationProps, CelebrationTrigger, CelebrationPlacement } from "./components/patterns/celebration"
export { CelebrationDialog } from "./components/patterns/celebration-dialog"
export type { CelebrationDialogProps } from "./components/patterns/celebration-dialog"
export { CountdownHero } from "./components/patterns/countdown-hero"
export type { CountdownHeroProps } from "./components/patterns/countdown-hero"
export { BottomSheetForm } from "./components/patterns/bottom-sheet-form"
export type { BottomSheetFormProps } from "./components/patterns/bottom-sheet-form"
export { BottomSheetFrame } from "./components/patterns/bottom-sheet-frame"
export type { BottomSheetFramePreset, BottomSheetFrameProps, SheetSurface } from "./components/patterns/bottom-sheet-frame"
export { ResponsiveOverlayFrame, ResponsiveOverlayFooter } from "./components/patterns/responsive-overlay-frame"
export type { ResponsiveOverlayFrameProps, ResponsiveOverlaySide } from "./components/patterns/responsive-overlay-frame"
export { SideDrawerFrame } from "./components/patterns/side-drawer-frame"
export type { SideDrawerFrameProps } from "./components/patterns/side-drawer-frame"
export { DetailSheetScaffold, DetailSheetHeader, DetailSheetBody } from "./components/patterns/detail-sheet-scaffold"
export type { DetailSheetScaffoldProps, DetailSheetHeaderProps } from "./components/patterns/detail-sheet-scaffold"
export { KeyboardAwareSheetFooter, useFocusedInputComfortScroll } from "./components/patterns/keyboard-aware-sheet-footer"
export type { FocusComfortScrollOptions, KeyboardAwareSheetFooterBehavior, KeyboardAwareSheetFooterProps } from "./components/patterns/keyboard-aware-sheet-footer"
export { MobileFloatingActionButton } from "./components/patterns/mobile-floating-action-button"
export type {
  MobileFloatingActionButtonBottomOffset,
  MobileFloatingActionButtonKeyboardBehavior,
  MobileFloatingActionButtonPlacement,
  MobileFloatingActionButtonProps,
  MobileFloatingActionButtonVariant,
} from "./components/patterns/mobile-floating-action-button"
export { MobileAppHeader } from "./components/patterns/mobile-app-header"
export type { MobileAppHeaderProps } from "./components/patterns/mobile-app-header"
export { MobileAppShell } from "./components/patterns/mobile-app-shell"
export type { MobileAppShellBottomNavMode, MobileAppShellBottomPadding, MobileAppShellProps } from "./components/patterns/mobile-app-shell"
export { SidebarNav } from "./components/patterns/sidebar-nav"
export type { SidebarNavItem, SidebarNavItemRender, SidebarNavProps } from "./components/patterns/sidebar-nav"
export { MobileTabBar } from "./components/patterns/commerce/mobile-tab-bar"
export type { MobileTabBarAddAction, MobileTabBarProps, MobileTabItem } from "./components/patterns/commerce/mobile-tab-bar"
export { ChipSelector } from "./components/patterns/chip-selector"
export type { ChipSelectorProps, ChipSelectorOption, ChipSelectorSelectionMode } from "./components/patterns/chip-selector"
export { CollapsibleChipField } from "./components/patterns/collapsible-chip-field"
export type { CollapsibleChipFieldProps } from "./components/patterns/collapsible-chip-field"
export { ChipFilterBar } from "./components/patterns/chip-filter-bar"
export type { ChipFilterBarProps } from "./components/patterns/chip-filter-bar"
export { Banner, bannerVariants } from "./components/patterns/banner"
export { Chip, chipVariants } from "./components/patterns/chip"
export type { ChipProps, ChipSelectedAppearance, ChipRemoveFocusFallback } from "./components/patterns/chip"
export { EmptyState } from "./components/patterns/empty-state"
export { AddTile } from "./components/patterns/add-tile"
export type { AddTileProps, AddTileSize } from "./components/patterns/add-tile"
export { CodeDisplay } from "./components/patterns/code-display"
export type { CodeDisplayProps, CodeDisplaySize, CodeDisplayTone, CodeDisplayCopyResult } from "./components/patterns/code-display"
export { FeatureComparisonTable } from "./components/patterns/feature-comparison-table"
export type { FeatureComparisonColumn, FeatureComparisonRow, FeatureComparisonTableProps, FeatureComparisonValue } from "./components/patterns/feature-comparison-table"
export { MonthCalendar, MonthCalendarExpandToggle, MonthCalendarHeader, buildMonthWeeks } from "./components/patterns/month-calendar"
export type { MonthCalendarEvent, MonthCalendarEventTone, MonthCalendarExpandToggleProps, MonthCalendarHeaderProps, MonthCalendarProps, MonthCalendarView } from "./components/patterns/month-calendar"
export { AgendaList } from "./components/patterns/agenda-list"
export type { AgendaListProps } from "./components/patterns/agenda-list"
export { KanbanColumn } from "./components/patterns/kanban-column"
export type { KanbanColumnProps, KanbanColumnTone } from "./components/patterns/kanban-column"
export { SelectableTile } from "./components/patterns/selectable-tile"
export type { SelectableTileMoveDirection, SelectableTileProps, SelectableTileShape } from "./components/patterns/selectable-tile"
export type { EmptyStateProps } from "./components/patterns/empty-state"
export { ErrorState, NotFoundIllustration } from "./components/patterns/error-state"
export type { ErrorStateKind, ErrorStateProps, NotFoundIllustrationProps } from "./components/patterns/error-state"
export { Prose } from "./components/patterns/prose"
export type { ProseProps, ProseSection } from "./components/patterns/prose"
export { DocumentPage } from "./components/patterns/document-page"
export type { DocumentPageLandmark, DocumentPageProps } from "./components/patterns/document-page"
export { FormField } from "./components/patterns/form-field"
export {
  FieldSet,
  FieldLegend,
  FieldGroup,
  FieldDescription,
  FieldError,
  FieldSeparator,
} from "./components/patterns/field"
export type {
  FieldSetGap,
  FieldSetProps,
  FieldLegendProps,
  FieldGroupProps,
  FieldDescriptionProps,
  FieldErrorProps,
  FieldSeparatorProps,
} from "./components/patterns/field"
export { ListItem } from "./components/patterns/list-item"
export type {
  ListItemProps,
  ListItemVariant,
  ListItemAlign,
  ListItemDensity,
  ListItemSlotWidth,
} from "./components/patterns/list-item"
export { SettingsListRow, SettingsSection } from "./components/patterns/settings-section"
export type { SettingsListRowControlProps, SettingsListRowProps, SettingsSectionProps, SettingsSectionVariant } from "./components/patterns/settings-section"
export { NotificationBadge } from "./components/patterns/notification-badge"
export { ProgressSteps } from "./components/patterns/progress-steps"
export { SearchBar } from "./components/patterns/search-bar"
export { SectionHeader } from "./components/patterns/section-header"
export { StatCard } from "./components/patterns/stat-card"
export type { StatCardProps, StatCardVariant } from "./components/patterns/stat-card"
export { Tag, tagVariants } from "./components/patterns/tag"
export type { TagProps, TagCategorical } from "./components/patterns/tag"
export { ResponsiveDialog, ResponsiveDialogTrigger, ResponsiveDialogContent, ResponsiveDialogHeader, ResponsiveDialogTitle, ResponsiveDialogDescription, ResponsiveDialogFooter, ResponsiveDialogClose, useMediaQuery, useResponsiveOverlayIsDesktop, useResponsiveOverlayDesktopMatch, responsiveOverlayBreakpointQueries, RESPONSIVE_OVERLAY_BREAKPOINT_VAR } from "./components/ui/responsive-dialog"
export type { ResponsiveDialogProps, ResponsiveOverlayBreakpoint, ResponsiveOverlayBreakpointOptions } from "./components/ui/responsive-dialog"
export { Toaster, useToast, toast, configureToast } from "./components/ui/toast"
export type { Toast, ToastVariant, ToastOptions, ToastFn, ToastViewportPosition, ToastPresetMessages } from "./components/ui/toast"
export { SkipLink } from "./components/ui/skip-link"
export type { SkipLinkProps } from "./components/ui/skip-link"
export { Container, containerVariants } from "./components/ui/container"
export type { ContainerProps } from "./components/ui/container"
export { Section, sectionVariants } from "./components/ui/section"
export type { SectionElement, SectionProps } from "./components/ui/section"
export { AdminShell } from "./components/patterns/shells/admin-shell"
export type { AdminShellProps } from "./components/patterns/shells/admin-shell"
export { AppShell } from "./components/patterns/shells/app-shell"
export type { AppShellProps } from "./components/patterns/shells/app-shell"
export { MarketingShell } from "./components/patterns/shells/marketing-shell"
export type { MarketingShellProps } from "./components/patterns/shells/marketing-shell"
export { FormRoot, FormSection, FormActions } from "./components/patterns/form"

// ─── Commerce Components ───
export { PriceDisplay, priceVariants } from "./components/patterns/commerce/price-display"
export { RatingDisplay } from "./components/patterns/commerce/rating-display"
export { QuantitySelector } from "./components/patterns/commerce/quantity-selector"
export { OrderSummary } from "./components/patterns/commerce/order-summary"
export { ProductCard } from "./components/patterns/commerce/product-card"
export type { ProductCardProps, ProductCardTag } from "./components/patterns/commerce/product-card"
export { ProductCarousel } from "./components/patterns/commerce/product-carousel"
export { ImageCarousel } from "./components/patterns/commerce/image-carousel"
export { BottomTabBar } from "./components/patterns/commerce/bottom-tab-bar"
export type { BottomTabBarFloatingPosition, BottomTabBarItem, BottomTabBarKeyboardBehavior, BottomTabBarProps } from "./components/patterns/commerce/bottom-tab-bar"
export { FilterBar } from "./components/patterns/commerce/filter-bar"
export { ReviewCard } from "./components/patterns/commerce/review-card"
export type { ReviewCardProps } from "./components/patterns/commerce/review-card"
export { ReviewSummary } from "./components/patterns/commerce/review-summary"
export type { ReviewSummaryProps } from "./components/patterns/commerce/review-summary"

// ─── Admin Components ───
export { KebabMenu } from "./components/patterns/admin/kebab-menu"
export type { KebabMenuItem, KebabMenuActionItem, KebabMenuSeparatorItem } from "./components/patterns/admin/kebab-menu"
export { BulkActions } from "./components/patterns/admin/bulk-actions"
export type { BulkActionsProps } from "./components/patterns/admin/bulk-actions"
export { StatusTabs } from "./components/patterns/admin/status-tabs"
export type { StatusTabItem } from "./components/patterns/admin/status-tabs"
export { SearchPanel } from "./components/patterns/admin/search-panel"
export { ImageUploader } from "./components/patterns/admin/image-uploader"
export { FileUpload } from "./components/patterns/file-upload"
export type { FileUploadProps, UploadedFile } from "./components/patterns/file-upload"
export { CompactFilePicker, ImageAttachmentPicker } from "./components/patterns/compact-file-picker"
export type { CompactFilePickerProps, ImageAttachment, ImageAttachmentPickerProps } from "./components/patterns/compact-file-picker"
export { ActionTile, QuickActionGrid } from "./components/patterns/quick-action-grid"
export type { ActionTileMediaPosition, ActionTileMediaSize, ActionTileProps, ActionTileVariant, QuickActionGridColumns, QuickActionGridGap, QuickActionGridProps, QuickActionGridSelectionMode } from "./components/patterns/quick-action-grid"
export { NotificationList } from "./components/patterns/admin/notification-list"
export { ChartControls } from "./components/patterns/admin/chart-controls"
export type { ChartControlsProps, Granularity, Period } from "./components/patterns/admin/chart-controls"
export type { NotificationItem } from "./components/patterns/admin/notification-list"
export {
  DataTable,
  DataTableTable,
  DataTableHeader,
  DataTableBody,
  DataTableRow,
  DataTableHead,
  DataTableCell,
  DataTableAvatarCell,
  DataTableImageCell,
  DataTableCheckboxCell,
  DataTableActionCell,
  DataTableInputCell,
  DataTableSelectCell,
  DataTableDateCell,
  DataTableNumberCell,
  DataTableDragHandleCell,
  DataTableLinkCell,
  DataTableBulkActions,
  DataTableSectionRow,
  DataTableAddRow,
  DataTableEmptyState,
  createDataTableDateColumn,
  createDataTableChipColumn,
  createDataTableSelectColumn,
} from "./components/patterns/admin/data-table"
export { getStickyCellProps } from "./components/patterns/admin/data-table"
export type {
  SortDirection,
  DataTableActionMenuItem,
  StickyPosition,
  DataTableRowId,
  DataTableSelectionMode,
  DataTableSelectContentPosition,
  DataTableSortState,
  DataTableEditTrigger,
  DataTableColumnWidth,
  DataTableCommitOptions,
  DataTableRowClickHandler,
  DataTableCellContext,
  DataTableColumnEditOptions,
  DataTableColumnOption,
  DataTableRowCommitHandler,
  DataTableColumn,
  DataTableSelectionState,
  DataTableSection,
  DataTableProps,
  DataTableDateColumnConfig,
  DataTableDateCellProps,
  DataTableChipColumnValue,
  DataTableChipColumnConfig,
  DataTableSelectColumnConfig,
  DataTableSectionRowProps,
  DataTableSectionHeadingSize,
} from "./components/patterns/admin/data-table"

export { SimplePagination } from "./components/patterns/simple-pagination"
export type { SimplePaginationProps, SimplePaginationFormat } from "./components/patterns/simple-pagination"

export { MenuDrawer } from "./components/patterns/menu-drawer"
export type { MenuDrawerProps, MenuDrawerSection, MenuDrawerItem } from "./components/patterns/menu-drawer"
export { MediaActionCluster } from "./components/patterns/media-action-cluster"
export type {
  MediaActionClusterAnchor,
  MediaActionClusterItem,
  MediaActionClusterLabelPosition,
  MediaActionClusterOrientation,
  MediaActionClusterPosition,
  MediaActionClusterProps,
} from "./components/patterns/media-action-cluster"
export { PhotoHero } from "./components/patterns/photo-hero"
export type { PhotoHeroAlign, PhotoHeroOverlay, PhotoHeroProps } from "./components/patterns/photo-hero"
export { Screen } from "./components/patterns/screen"
export type { ScreenDesktopLayout, ScreenHeight, ScreenLandmark, ScreenPadding, ScreenProps } from "./components/patterns/screen"
export { Footer } from "./components/patterns/footer"
export type { FooterProps, FooterLinkGroup, FooterLink, FooterSocialLink, FooterLinkRender } from "./components/patterns/footer"
export { ShareButtons } from "./components/patterns/share-buttons"
export type { ShareButtonsProps, ShareProvider, ShareLayout, ShareRegion, ShareCopyResult } from "./components/patterns/share-buttons"
export { BannerCarousel } from "./components/patterns/banner-carousel"
export type { BannerCarouselProps, BannerItem } from "./components/patterns/banner-carousel"
export { ContentCarousel } from "./components/patterns/content-carousel"
export type { ContentCarouselProps } from "./components/patterns/content-carousel"
export { ScrollRow, ScrollRowItem } from "./components/patterns/scroll-row"
export type { ScrollRowProps, ScrollRowItemProps, ScrollRowSnap, ScrollRowGutter, ScrollRowGap } from "./components/patterns/scroll-row"
export { StickyActionBar } from "./components/patterns/sticky-action-bar"
export type { StickyActionBarProps } from "./components/patterns/sticky-action-bar"
export { CategoryNav } from "./components/patterns/category-nav"
export type { CategoryNavItem, CategoryNavProps } from "./components/patterns/category-nav"
export { CategoryScroll } from "./components/patterns/category-scroll"
export type { CategoryScrollItem, CategoryScrollProps } from "./components/patterns/category-scroll"

export { SyncStatusBadge } from "./components/ui/sync-status-badge"
export type { SyncStatusBadgeProps, SyncState } from "./components/ui/sync-status-badge"
export { StatusActionBadge, SyncStatusButton } from "./components/ui/status-action-badge"
export type { StatusActionBadgeProps, StatusActionBadgeState } from "./components/ui/status-action-badge"
export { DropdownFilter } from "./components/ui/dropdown-filter"
export type { DropdownFilterProps, DropdownFilterOption } from "./components/ui/dropdown-filter"
export { FilterChip } from "./components/patterns/filter-chip"
export type { FilterChipProps } from "./components/patterns/filter-chip"
export { FilterPill } from "./components/patterns/filter-pill"
export type { FilterPillProps, FilterPillSize } from "./components/patterns/filter-pill"
export { ImageOverlayAction } from "./components/patterns/image-overlay-action"
export type {
  ImageOverlayActionPlacement,
  ImageOverlayActionProps,
  ImageOverlayActionSize,
  ImageOverlayActionTone,
} from "./components/patterns/image-overlay-action"
export { ThumbnailCard } from "./components/patterns/thumbnail-card"
export type {
  ThumbnailCardAspect,
  ThumbnailCardOrientation,
  ThumbnailCardProps,
} from "./components/patterns/thumbnail-card"
export { PresenceIndicator } from "./components/patterns/presence-indicator"
export type { PresenceIndicatorProps } from "./components/patterns/presence-indicator"
export { ReviewOverlay } from "./components/patterns/review-overlay"
export type { ReviewOverlayProps, ReviewPin } from "./components/patterns/review-overlay"

// ─── Utilities ───
export { cn } from "./lib/utils"

// #505: 開いているモーダル（Dialog / Sheet / AlertDialog）の横断判定。
// 消費側が `[role="dialog"][data-state="open"]` のような DS 内部実装への
// DOM 直参照を書かずに「いま何か開いているか」を判定するための入口。
export {
  useHasOpenModal,
  useOpenModalCount,
  getOpenModalCount,
  subscribeOpenModals,
} from "./lib/modal-stack"
// 消費側が独自の入力欄に同じ IME ガードを張れるように公開する（issue #301）。
// guardEscapeDuringIme は独自レイヤーの onEscapeKeyDown 用（issue #809）
export { isImeComposing, guardEscapeDuringIme } from "./lib/ime"
export type { ImeComposableKeyEvent } from "./lib/ime"
export {
  weddingCategories,
  projectCategories,
  getCategoricalColor,
  getCategoricalSubtle,
  getCategoricalBold,
} from "./lib/category-presets"
export type { CategoryPresetItem } from "./lib/category-presets"
// カテゴリ識別色（--Categorical-1..16）の consumer 向け公開ヘルパー（issue #452）
export {
  CATEGORICAL_SURFACE_CLASS,
  CATEGORICAL_DOT_CLASS,
  categoricalSurfaceClass,
  categoricalVar,
} from "./lib/categorical"
export type { CategoricalIndex } from "./lib/categorical"

// さわり心地の土台（ばね・指の速度・着地の予測・端の抵抗）。native/ui からも同じ関数を出す。
// 原則と部品ごとの対応は docs/motion-feel.md
export {
  createSpringAnimator,
  createVelocityTracker,
  decelerationRates,
  isSpringAtRest,
  pickSnapPoint,
  projectMomentum,
  projectPosition,
  RUBBER_BAND_CONSTANT,
  rubberBand,
  rubberBandClamp,
  springPresets,
  springToPhysics,
  stepSpring,
} from "./lib/motion"
export type {
  SnapChoice,
  SpringAnimator,
  SpringAnimatorOptions,
  SpringConfig,
  SpringFrame,
  SpringPhysics,
  SpringPresetName,
  SpringRestOptions,
  SpringState,
  VelocityTracker,
  VelocityTrackerOptions,
} from "./lib/motion"

// 触覚の差し込み口（native/ui と同じ形）。docs/haptics.md
export { configureHaptics, HapticsProvider, triggerHaptic, useHaptic } from "./lib/haptics"
export type { HapticHandler, HapticKind, HapticsProviderProps } from "./lib/haptics"

export { SemanticIcon, SEMANTIC_ICONS } from "./components/ui/semantic-icon"
export type { SemanticIconProps, SemanticIconName } from "./components/ui/semantic-icon"
