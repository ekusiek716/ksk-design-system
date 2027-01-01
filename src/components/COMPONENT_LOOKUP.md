# Component Lookup（AI必読）

> **このファイルは `node scripts/generate-component-lookup.mjs` で自動生成されています。手動編集しないでください。**

コンポーネントを使う前に必ずこのファイルを確認し、既存コンポーネントを再利用すること。
独自でコンポーネントを定義する前に、ここに同等品がないか確認すること。

---

## UI Components（src/components/ui/）

| Component | Import | Variants | Stories |
|-----------|--------|----------|---------|
| Accordion, AccordionItem, AccordionTrigger, AccordionContent | `@/components/ui/accordion` | — | ThreeItems, MultipleOpen, Large, MixedSizeOverride, InvalidWhileClosed |
| AlertDialog, AlertDialogTrigger, AlertDialogPortal, AlertDialogOverlay, AlertDialogContent, AlertDialogHeader, AlertDialogFooter, AlertDialogTitle, AlertDialogDescription, AlertDialogAction, AlertDialogCancel | `@/components/ui/alert-dialog` | — | Default, Small, ConfirmActionIsImmediatelyClickable, CancelClosesWithoutAction, NestedInDialog, PopoverCoordination |
| Alert, AlertTitle, AlertDescription | `@/components/ui/alert` | **variant**: `success`, `info`, `error`, `warning`, `inline-info`, `inline-caution`, `inline-warning` | Info, Success, Error, Warning, InlineInfo, InlineCaution, InlineWarning, AllVariants, Prop-based API (auto icon), Prop-based + action, InlinePropBased, IconAlignment |
| AutoGrowTextarea | `@/components/ui/auto-grow-textarea` | — | DefaultComment, CompactTitleEditor |
| Avatar, AvatarImage, AvatarFallback | `@/components/ui/avatar` | — | WithImage, Fallback, Sizes, Group |
| Badge | `@/components/ui/badge` | **variant**: `default`, `secondary`, `outline`, `destructive`, `success`, `warning`, `info`, `subtle`, `ghost` | Default, Secondary, Outline, Destructive, Success, Warning, Info, Subtle, Ghost, AllVariants |
| Breadcrumb, BreadcrumbList, BreadcrumbItem, BreadcrumbLink, BreadcrumbPage, BreadcrumbSeparator, BreadcrumbEllipsis | `@/components/ui/breadcrumb` | — | ThreeLevel, WithEllipsis, AsChildRouterLink |
| Button | `@/components/ui/button` | **variant**: `default`, `secondary`, `secondary-switch`, `tertiary`, `ghost`, `ghost-neutral`, `ghost-destructive`, `ghost-success`, `destructive`, `info`, `warning`, `success`, `link`, `glass`, `glass-inverse`, `glass-accent`, `accent`, `inverse`, `ghost-inverse`<br>**size**: `xs`, `sm`, `default`, `lg`, `xl`, `hero`, `icon`, `icon-sm`, `icon-lg`, `icon-xl`, `icon-fab`, `match`<br>**layout**: `horizontal`, `vertical`<br>**wrap**: `true` | Default, Secondary, SecondarySwitch, Tertiary, Ghost, Destructive, Link, AllVariants, StatusVariants, GhostTones, AllSizes, Hero, Inverse on Dark Background, Real UI — Hero Section CTAs, Disabled, DisabledAllVariants, IconButton, Glass — Liquid Glass (iOS 26), Glass Inverse on Dark Background, Glass Accent — FAB (Floating Action Button), Glass — ボケ感デモ（動くコンテンツ上）, Glass — カーソル追従スペキュラ, WithIcon, PressDoesNotShiftLayout, DisabledIsNotClickable, FocusRingIsVisible, TouchTargetsDoNotOverlap, WrapAtNarrowWidth, Loading, LeavingPage, LoadingKeepsWidthAndBlocksClick |
| Calendar | `@/components/ui/calendar` | — | Single, NavigatesMonths, Range |
| Card, CardHeader, CardTitle, CardDescription, CardAction, CardContent, CardFooter | `@/components/ui/card` | **elevation**: `none`, `sm`, `md`, `lg`<br>**variant**: `default`, `media` | FullCard, MinimalCard, HeaderOnly, OnSameColorGround, Pressable, Elevation, Selectable |
| CheckboxCardGroup, CheckboxCardItem | `@/components/ui/checkbox-card` | — | Default, WithDescription, WithExpandedContent, Disabled, AccessibleNameIsLabelOnly, DescriptionOnlyIsNotReadTwice |
| CheckboxField | `@/components/ui/checkbox-field` | — | Default, WithDescription, WithError, LongLabelWrap, Disabled |
| CheckboxGroup, CheckboxGroupItem | `@/components/ui/checkbox-group` | — | Default, Required, WithError, SingleColumn |
| Checkbox | `@/components/ui/checkbox` | — | Default, Checked, Disabled, DisabledChecked, WithLabel, MultipleOptions, Row Layout (label/description/count), Real UI — Filter Sidebar |
| CoachMark | `@/components/ui/coach-mark` | — | Default, Brand, Placements, Onboarding, Hover |
| CodeInput | `@/components/ui/code-input` | — | Otp, Invalid, LongInviteCode, Disabled |
| Collapsible, CollapsibleTrigger, CollapsibleContent | `@/components/ui/collapsible` | — | Default, FAQ |
| Combobox | `@/components/ui/combobox` | — | Default, FiltersAndSelects, WithKeywords, KeyboardSelect, WithDisabledOption, InvalidInFormField |
| CommitAutoGrowTextarea | `@/components/ui/commit-auto-grow-textarea` | — | Default, MinRows |
| CommitInput | `@/components/ui/commit-input` | — | InputCommitTiming |
| CommitTextarea | `@/components/ui/commit-textarea` | — | Default, Empty, Disabled |
| Container | `@/components/ui/container` | **size**: `narrow`, `page`, `wide`, `fluid`<br>**gutter**: `none`, `tight`, `default`, `spacious`, `fluid` | Sizes, FluidGutter |
| CountdownTimer | `@/components/ui/countdown-timer` | — | Filled, Ghost, Compact, DayGranularity, Ended, AllVariants |
| DateField | `@/components/ui/date-field` | — | Default, WithInitialValue, CustomPlaceholder, Disabled, CustomFormat, WithTriggerLabel |
| DatePicker, DateRangePicker | `@/components/ui/date-picker` | — | Default, WithInitialValue, FutureValueOpensSelectedMonth, WithDefaultMonth, Clearable, Disabled, RangePicker, CalendarOnly, CalendarRange, InvalidInFormField |
| DateTimePicker | `@/components/ui/date-time-picker` | — | Default, Empty, Bounded |
| Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogOverlay, DialogPortal, DialogTitle, DialogTrigger | `@/components/ui/dialog` | — | WithTrigger, WithForm, FocusOptions, TopPositionLongList, Fullscreen, FullscreenUntilMd, HeaderBarOnClose, FullscreenSafeAreaOptOut, ReportShop, StackedFooter, OpensAndIsImmediatelyInteractive, Sizes, ClosesOnEscape, TrapsFocus, StacksAboveNestedSheets, ConfirmDialogStacksAboveSheet, TitleLevelFullscreenDefault, TitleLevelExplicit, TitleLevelCenterDefault, ChildDescriptionIsLinked, NoDescriptionLeavesNoDescribedBy, DescriptionPropIsLinked, ExplicitDescribedByWins, DynamicChildDescriptionIsLinked, NestedSelectKeyboard |
| DropdownFilter | `@/components/ui/dropdown-filter` | — | Default, ActiveFilter, WithIcons（ビュー切替・アイコン付き）, MultipleFilters |
| DropdownMenu, DropdownMenuPortal, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuItem, DropdownMenuCheckboxItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent | `@/components/ui/dropdown-menu` | — | Default, WithCheckbox, WithRadio, WithSubmenu, OpensAndSelectsItem, NavigatesWithKeyboard |
| EmojiIcon | `@/components/ui/emoji-icon` | — | Default, Sizes, InSlots |
| ErrorBoundary | `@/components/ui/error-boundary` | — | Default, EmbeddedWithRetry, CustomFallback |
| Form, FormItem, FormLabel, FormControl, FormDescription, FormMessage, FormField | `@/components/ui/form` | — | BasicForm, WithSelect, ShowsValidationErrorAndClearsOnInput |
| Highlight | `@/components/ui/highlight` | — | Default, NoMatch, SpecialCharacters |
| HoverCard, HoverCardTrigger, HoverCardContent | `@/components/ui/hover-card` | — | Default |
| IconBadge | `@/components/ui/icon-badge` | **size**: `md`, `ml`, `lg`<br>**appearance**: `accent`, `plain`<br>**tone**: `accent`, `info`, `success`, `warning`, `caution` | Medium, MediumLarge, Large, Tones, InCardFlow |
| ImageGallery | `@/components/ui/image-gallery` | — | Thumbnail, Dot, Square, Single |
| Input | `@/components/ui/input` | — | Default, WithPlaceholder, Disabled, Error, WithLabel, FileInput, Inline |
| KskLabelsProvider, KSK_DEFAULT_LABELS | `@/components/ui/ksk-labels` | — | Default, English, CustomLabels |
| Label | `@/components/ui/label` | — | Default, WithRequiredMarker, Unstyled, DisabledState |
| MultiSelect | `@/components/ui/multi-select` | — | Default, WithTriggerLabel, InvalidInFormField, FocusReturnsToTriggerAfterClear |
| NavigationBar | `@/components/ui/navigation-bar` | — | Default, WithCloseButton, TitleOnly, CustomRightSlot, Liquid Glass — over gradient, Liquid Glass — over photo tone, LabeledBack, LabeledBackLongNoTitle, LabeledBackLongWithTitle, LabeledBackOverflowWithTitle, LabeledBackShortNarrow, LabeledBackLongNoTitleNarrow |
| NumberInput | `@/components/ui/number-input` | — | Default, WithMinMax, WithStep, CurrencyFormat, WithUnit, Disabled |
| Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious, PaginationEllipsis | `@/components/ui/pagination` | — | FivePages, WithEllipsis, WithBuildPageItems, AsChildRouterLink |
| PillToggle | `@/components/ui/pill-toggle` | — | Default, TwoState, Small, FullWidthThree, FullWidthTwo, FullWidthFour, RadioInFormField, Named |
| Popover, PopoverTrigger, PopoverContent, PopoverAnchor | `@/components/ui/popover` | — | ClickToShow, SimpleContent |
| PortalContainerProvider | `@/components/ui/portal-container` | — | Dialog がスコープ内テーマを継承する, DropdownMenu がスコープ内テーマを継承する, Select がスコープ内テーマを継承する, Provider 無しでは document.body へ描画する（後方互換） |
| ProgressRing | `@/components/ui/progress-ring` | — | Default, Empty, Full, AllSizes, CustomLabel, Animated, 任意サイズ・ストローク, 配色のカスタマイズ, 過大なストロークの丸め, トーン（意味名の色指定）, 線端 |
| Progress | `@/components/ui/progress` | — | Default, Empty, Half, Full, ColorVariants, DurationVariants, AutoColor, AllStates |
| RadioGroup, RadioGroupItem | `@/components/ui/radio-group` | — | ThreeOptions, WithDisabled, WithDescription, HoverState, HitTarget, CardRows, Invalid |
| ResponsiveDialog, ResponsiveDialogTrigger, ResponsiveDialogContent, ResponsiveDialogHeader, ResponsiveDialogTitle, ResponsiveDialogDescription, ResponsiveDialogFooter, ResponsiveDialogClose, RESPONSIVE_OVERLAY_BREAKPOINT_VAR | `@/components/ui/responsive-dialog` | — | Default |
| ScrollArea, ScrollBar | `@/components/ui/scroll-area` | — | VerticalScroll, LongText |
| SectionNav | `@/components/ui/section-nav` | — | Vertical, Horizontal, StickyGuide |
| Section | `@/components/ui/section` | **spacing**: `sm`, `md`, `lg`, `xl`<br>**background**: `none`, `subtle`, `accent-subtle` | FullBleedBandWithContainedContent |
| Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue | `@/components/ui/select` | **size**: `sm`, `default`, `lg` | WithPlaceholder, WithGroups, WithDisabledItem, DisabledSelect, OpensAndSelectsOption, SelectsWithKeyboard, FitsShortViewport, KeepsMaxHeightOnTallScreen, InvalidInFormField, KeepsOwnDescribedByInFormField |
| SEMANTIC_ICONS, SemanticIcon | `@/components/ui/semantic-icon` | — | — |
| Separator | `@/components/ui/separator` | — | Horizontal, Vertical |
| Sheet, SheetTrigger, SheetClose, SheetContent, SheetHeader, SheetFooter, SheetTitle, SheetDescription, SheetDragIndicator | `@/components/ui/sheet` | **side**: `top`, `bottom`, `left`, `right`, `float`, `float-glass`, `bottom-glass`<br>**size**: `sm`, `md`, `lg` | BottomSheet, FloatSheet, TopSheet, FloatSheetTallContent, RightSheet, Sizes, A11yOptions, TitleAutoFocusAppearance, Float Glass (Liquid Glass), Bottom Glass (Liquid Glass), BottomSheet — swipeToClose, Float — 仮想キーボード追従, BottomSheet — swipeToClose (full height / scrollable), BottomSheet — Snap 0.4/0.9, BottomSheet — Snap 中身から引く, BottomSheet — Snap (push-up layout), BottomSheet — nested (#158), OpensAndIsImmediatelyInteractive, ChildDescriptionIsLinked, ChildDescriptionIsLinkedWithSwipeToClose, NoDescriptionLeavesNoDescribedBy, ChildDescriptionIsLinkedWithSnapPoints, ChildDescriptionIsLinkedWithSwipeSideDrawer, DescriptionPropIsLinked, ExplicitDescribedByWins, SwipeToCloseKeepsTextareaDrag, SwipeToCloseKeepsSliderDrag, SnapBodyPullMouse |
| Skeleton, SkeletonText | `@/components/ui/skeleton` | — | CardSkeleton, TextSkeleton, SkeletonText (5 lines) |
| SkipLink | `@/components/ui/skip-link` | — | Default |
| Slider | `@/components/ui/slider` | — | Default, Range, WithLabel, Range — 最小値/最大値を別々にラベル付け, Disabled, RangeHomeEndMovesFocusedThumb, NoValueStaysSingleThumb |
| SOCIAL_ICON_LABELS, SOCIAL_ICON_DATA, SOCIAL_ICON_PLATFORMS | `@/components/ui/social-icon-data` | — | — |
| SocialIcon, SOCIAL_ICON_PLATFORMS, SOCIAL_ICON_LABELS | `@/components/ui/social-icon` | — | Default, AllPlatforms, AllMono, Tones |
| SocialLoginButton | `@/components/ui/social-login-button` | — | Line, Google, Apple, Amazon, AllProviders, LightAndDark, Loading |
| Spinner | `@/components/ui/spinner` | — | Default, AllSizes |
| StarRating | `@/components/ui/star-rating` | — | Interactive, AllowClear, ReadOnly, Sizes, InFormFieldGroup, EnglishLabels |
| StatusActionBadge, SyncStatusButton | `@/components/ui/status-action-badge` | — | AllStates, Actionable, Compact |
| SubNav | `@/components/ui/sub-nav` | — | Underline, Chip, WithBadge, WithDescriptions |
| Switch | `@/components/ui/switch` | — | Default, Checked, Disabled, DisabledChecked, WithLabel, SettingsList |
| SyncStatusBadge | `@/components/ui/sync-status-badge` | — | Syncing, Success, Error, Offline, AllStates |
| Tabs, TabsList, TabsTrigger, TabsContent | `@/components/ui/tabs` | — | ThreeTabs, WithDisabledTab, Vertical, SwitchesByClickAndArrowKeys |
| Textarea | `@/components/ui/textarea` | — | Default, WithPlaceholder, Disabled, Error, AutoGrow |
| TimePicker | `@/components/ui/time-picker` | — | Default, 15分刻み, InvalidInFormField, キーボードで開いて Enter（値が変わらない） |
| Toaster | `@/components/ui/toast` | **variant**: `default`, `success`, `caution`, `warning`, `info` | Default, Success, Caution, Warning, Info, AllVariants, Fire-and-forget (no <Toaster />), viewport の下端 offset（--Toast-Viewport-Offset-Bottom）, 中央寄せ（position=bottom-center）, AnnouncesViaLiveRegion |
| Tooltip, TooltipTrigger, TooltipContent, TooltipProvider | `@/components/ui/tooltip` | — | HoverToShow, OnIconButton |

---

## Pattern Components（src/components/patterns/）

### patterns/（汎用）

| Component | Import | Variants | Stories |
|-----------|--------|----------|---------|
| AddTile | `@/components/patterns/add-tile` | — | Default, Small, CustomIcon, Disabled, InGrid |
| AgendaList | `@/components/patterns/agenda-list` | — | Default, WithSelectedDate, FixedDates, Empty, ReadOnly, CategoryAccent |
| AppHeader | `@/components/patterns/app-header` | — | Default, WithBack, WithSubtitle, WithMenu, Sticky, Glass — Liquid Glass (over gradient), Transparent — scrollable reveal, NavWithRenderSlot |
| BannerCarousel | `@/components/patterns/banner-carousel` | — | Default, NoHeader, Tall |
| Banner | `@/components/patterns/banner` | **density**: `default`, `compact`<br>**layout**: `card`, `bar`<br>**variant**: `info`, `success`, `warning`, `caution` | Info, Success, Warning, Caution, WithAction, AllVariants, Compact, Bar, Dismissible, LiveRegions |
| BottomSheetForm | `@/components/patterns/bottom-sheet-form` | — | Default, WithLoading |
| BottomSheetFrame | `@/components/patterns/bottom-sheet-frame` | — | MobileFull, MobileForm, DesktopFloating, Glass — mobile snap, MobilePage, KeyboardHideFallback, swipeToClose + DetailSheetScaffold (#164), TitleLevelPageDefault, TitleLevelPartialDefault, TitleLevelExplicit |
| CategoryNav | `@/components/patterns/category-nav` | — | Default, WithSelection, LongNamesAndCounts |
| CategoryScroll | `@/components/patterns/category-scroll` | — | Default, CircleShape, GridLayout |
| CelebrationDialog | `@/components/patterns/celebration-dialog` | — | Basic, Bounce Emoji / Auto Dismiss, Iconsax Badge（emoji の代わり）, Custom Confetti Colors |
| Celebration | `@/components/patterns/celebration` | — | Confetti, InlineEmoji, Actions Slot / Interactive, Custom Duration / Colors / DriftRange, Emoji Animation: Bounce, Effect: Burst（クラッカー演出）, Cardless / Tap Dismiss |
| ChipFilterBar | `@/components/patterns/chip-filter-bar` | — | Default, CustomResultCountLabel, Sticky, StickyWithoutResultCount, StickyWithGutter, FluidGutterAlignsWithContainer, Bare, TouchTargetNotClipped |
| ChipSelector | `@/components/patterns/chip-selector` | — | MultiSelect, SingleSelect, SelectionModeSingle, SelectionModeMultiple, MultipleKeepsFocusOnToggle, SelectionModeUnspecified, LabelledByHeading, SingleSelectScalar, WithMax, WrappedRowsDoNotOverlap, SubtleSelection |
| Chip | `@/components/patterns/chip` | **variant**: `filled`, `accent`, `outline`<br>**size**: `xs`, `sm`, `md`, `lg`, `tile`<br>**shape**: `pill`, `rounded`, `square`<br>**wrap**: `true` | Filled, Accent, Outline, AllVariants, AllSizes, Selected, SelectedSubtle, Removable, SquareShape, WithCount, TileAndSoldOut, AsLink, Real UI — Filters & Status, Touch selection stable, TileTouchTargetNotShrunk, ExtraSmall, RoundedShape, WrapAtNarrowWidth |
| CoachMarkOverlay | `@/components/patterns/coach-mark-overlay` | — | MultiStepTour, Localized labels (EN), BrandVariant, MissingTarget, FocusTrap |
| CodeDisplay | `@/components/patterns/code-display` | — | Default, Large, Accent, LongCode, WithoutCopy |
| CollapsibleChipField | `@/components/patterns/collapsible-chip-field` | — | WithLabel, WithIcon, RequiredNoClear, CollapsedDisclosure, AlwaysExpanded, EscapeInsideDialog, AlignedWithFormFieldRows, WrapsWhenNarrow |
| CompactFilePicker, ImageAttachmentPicker | `@/components/patterns/compact-file-picker` | — | SingleImageReplacement, MultiImageAttachments, ListPreview, LoadingWithCustomLabel |
| ConfirmDialog, ConfirmDialogProvider | `@/components/patterns/confirm-dialog` | — | Default, Destructive, WithLoading, UseConfirm |
| ContentCarousel | `@/components/patterns/content-carousel` | — | Default, AutoPlay, WithoutControls |
| CookieConsent | `@/components/patterns/cookie-consent` | — | Default, CustomLabels, OnDecideCallback |
| CountdownHero | `@/components/patterns/countdown-hero` | — | Upcoming, Today, Past, With Illustration Slot, ISO String targetDate, With dateLabel (目標日を数字の下に), Today with todayValue (0 の代わりに文字), Interactive |
| DetailSheetScaffold, DetailSheetHeader, DetailSheetBody | `@/components/patterns/detail-sheet-scaffold` | — | ReadOnlyTitle, EditableTitle, WithCloseButton, InSheetTitleIsSheetName, WithoutLeading, CloseOnly |
| DocumentPage | `@/components/patterns/document-page` | — | PrivacyPolicy, WithoutLastUpdated, InsideShell |
| EmptyState | `@/components/patterns/empty-state` | — | WithAction, Minimal, WithIconOnly, With dual action (recommended layout), Compact, Inline |
| ErrorState, NotFoundIllustration | `@/components/patterns/error-state` | — | DefaultWithRetry, CustomMessages, WithoutRetry, NotFound |
| FeatureComparisonTable | `@/components/patterns/feature-comparison-table` | — | Default, ThreeColumns |
| FieldSet, FieldLegend, FieldGroup, FieldDescription, FieldError, FieldSeparator | `@/components/patterns/field` | — | 3セクションの長いフォーム, SeparatorWithLabel, CompactFilterGroups, LegendSpacing |
| FileUpload | `@/components/patterns/file-upload` | — | Default, Multiple |
| FilterChip | `@/components/patterns/filter-chip` | — | Inactive, ActiveWithValue, Toggle, SubtleToggle, Group |
| FilterPill | `@/components/patterns/filter-pill` | — | Default, Active, ActiveWithoutClear, Bar, OpensPanelAndClears, WithIcon |
| Footer | `@/components/patterns/footer` | — | Default, Minimal, WithRenderSlot, WithExtra, WithPaymentIcons |
| FormField | `@/components/patterns/form-field` | — | WithInput, Required, WithError, WithDescription, WithTextarea, WithCharacterCountAndError, WithSelect, CompleteForm, HorizontalRows, GroupRows, GroupChipSelectorAutoName |
| FormRoot, FormSection, FormActions | `@/components/patterns/form` | — | Default |
| ImageOverlayAction | `@/components/patterns/image-overlay-action` | — | FavoriteToggle, CarouselArrows, Sizes, KeepsHitAreaAndStopsPropagation |
| KanbanColumn | `@/components/patterns/kanban-column` | — | Board, CategoryBoard |
| KeyboardAwareSheetFooter | `@/components/patterns/keyboard-aware-sheet-footer` | — | Fixed, HideWhenKeyboardOpen, Glass |
| ListItem | `@/components/patterns/list-item` | — | WithSlots, Interactive, WithBottomSlot, AlignCenter, DensityCompact, WithFooterSlot, WithSecondaryAction, RightSlotWidth |
| ListSkeleton, GridSkeleton | `@/components/patterns/list-skeletons` | — | Default, WithoutFilter, FewRows |
| MediaActionCluster | `@/components/patterns/media-action-cluster` | — | Vertical, Horizontal, Auto orientation, No auto-hide |
| MenuDrawer | `@/components/patterns/menu-drawer` | — | Default, NoBanner, CloseAboveMd |
| MobileAppHeader | `@/components/patterns/mobile-app-header` | — | WithStatusSlot, WithPendingCount, WithTopAlignment |
| MobileAppShell | `@/components/patterns/mobile-app-shell` | — | FourTabPwaShell, DesktopSidebarHandoff, FixedViewportApp |
| MobileFloatingActionButton | `@/components/patterns/mobile-floating-action-button` | — | WithBottomNavOffset, WithLabel, Glass (Liquid Glass), Glass (with label), With pill BottomTabBar inline, Full width CTA, With ad banner offset (bottomOffsetExtra) |
| MonthCalendar, MonthCalendarExpandToggle, MonthCalendarHeader | `@/components/patterns/month-calendar` | — | Default, Keyboard, MondayStart, English, MobileWeekWithAgenda, CategoryAccent, HeaderAndExpandToggle |
| NotificationBadge | `@/components/patterns/notification-badge` | — | SingleDigit, DoubleDigit, MaxOverflow, CustomMax, Zero, VariousCounts, WithIcon |
| PhotoHero | `@/components/patterns/photo-hero` | — | BottomAligned, CenterAligned, NoOverlay |
| PresenceIndicator | `@/components/patterns/presence-indicator` | — | Default, WithBadge, Offline, NameOnly, 狭幅で非表示にする例（className） |
| ProgressSteps | `@/components/patterns/progress-steps` | — | Step2Active, FirstStep, ThirdStep, AllComplete, ThreeSteps |
| AUTO_PROMPT_SUPPRESSION_EVENT, AutoPrompt, PromptCoordinatorProvider | `@/components/patterns/prompt-coordinator` | — | Default, 予約した案内を順番に表示する |
| Prose | `@/components/patterns/prose` | — | PrivacyPolicy, SingleSection |
| ActionTile, QuickActionGrid | `@/components/patterns/quick-action-grid` | — | EmojiOnly, IconAndLabel, WithMeta, IndicatorOverride, SelectedWithoutDescription, NarrowWithLongMeta, SingleSelection, InFormFieldGroup, MultipleSelection, LaunchersWithoutSelectionMode, Illustration, ColorSwatch |
| ResponsiveOverlayFrame, ResponsiveOverlayFooter | `@/components/patterns/responsive-overlay-frame` | — | Short form (mobile-form), Long keyboard-aware form (mobile-page), mobile-full preset, breakpoint=lg, breakpoint=product-theme, snapPoints は dialog に変換されない, float サイド（カード型）, float-glass サイド（ガラス素材）, float サイド（長い内容・既定の最大高さと safe-area）, plain preset（素の bottom シート） |
| ReviewOverlay | `@/components/patterns/review-overlay` | — | Default, WithPins |
| Screen | `@/components/patterns/screen` | — | ScrollableWithFooter, WithHeader, FixedPhotoHero, OnboardingCard, NestedInAppMain |
| ScrollRow, ScrollRowItem | `@/components/patterns/scroll-row` | — | Default, ItemWidths, ContentWidth, SnapMandatory, FitsWithoutScrolling, WithoutArrows, WithActions, ArrowsMoveFocusAtTheEnd, KeyboardScrollsTextOnlyRow, RightToLeft, TabRevealsPartlyHiddenCard |
| SearchBar | `@/components/patterns/search-bar` | — | Default, WithValue, Disabled, WithOnSearch, AsForm |
| SectionHeader | `@/components/patterns/section-header` | — | WithAction, WithoutAction, TitleOnly, WithGhostButton |
| SelectableTile | `@/components/patterns/selectable-tile` | — | Shapes, MovableGrid, KeyboardMove |
| SettingsSection, SettingsListRow | `@/components/patterns/settings-section` | — | Group, Card, Danger, CompactSpacing, WithIconAndChevron, LinkedControl, LinkedRadioGroup |
| ShareButtons | `@/components/patterns/share-buttons` | — | Circle, Inline, SelectiveProviders, JapanDefault, ExtendedProviders, With onShare tracking, BlockPrimary |
| SideDrawerFrame | `@/components/patterns/side-drawer-frame` | — | RightDrawer, LeftDrawer, RightDrawer — swipeToClose, LeftDrawer — swipeToClose, Glass |
| SidebarNav | `@/components/patterns/sidebar-nav` | — | Default, Collapsed, Links, LongLabel, RouterLinkRender, Inverse |
| SimplePagination | `@/components/patterns/simple-pagination` | — | アイテム数指定 (items), ページ数指定 (pages), compact (モバイル省略表示), 境界での disabled, 0 件 |
| StatCard | `@/components/patterns/stat-card` | — | TrendUp, TrendDown, NoTrend, Variants, Interactive, MultipleCards, ElevationNone, NarrowTwoColumn |
| StickyActionBar | `@/components/patterns/sticky-action-bar` | — | Default, TwoButtons, NoBorder |
| SwipeRow | `@/components/patterns/swipe-row` | — | Default, SingleAction, PressableChildren, KeyboardAccessible |
| TagInput | `@/components/patterns/tag-input` | — | Default, WithInitialTags, WithMax, 上限までキーボードで足す（フォーカスが残る）, Disabled, WithFormField |
| Tag | `@/components/patterns/tag` | **variant**: `default`, `brand`, `caution`, `success`, `warning`, `info` | Default, Brand, Caution, Success, Warning, Info, AllVariants, Categorical, CategoricalWithDot, CategoricalHelpers |
| ThumbnailCard | `@/components/patterns/thumbnail-card` | — | Vertical, Horizontal, WithSecondaryAction, Strip, WholeCardClickableWithSecondaryAction |

### patterns/admin/

| Component | Import | Variants | Stories |
|-----------|--------|----------|---------|
| BulkActions | `@/components/patterns/admin/bulk-actions` | — | Default, ManySelected |
| ChartControls | `@/components/patterns/admin/chart-controls` | — | Default, PeriodOnly |
| DataTable, DataTableTable, DataTableHeader, DataTableBody, DataTableRow, DataTableHead, DataTableCell, DataTableAvatarCell, DataTableImageCell, DataTableCheckboxCell, DataTableActionCell, DataTableInputCell, DataTableSelectCell, DataTableDateCell, DataTableNumberCell, DataTableDragHandleCell, DataTableLinkCell, DataTableBulkActions, DataTableSectionRow, DataTableAddRow, DataTableEmptyState, DATA_TABLE_WIDTH_PX | `@/components/patterns/admin/data-table` | **align**: `left`, `center`, `right` | Default, Rows / Columns API, Rich Columns (CellContext API), Empty, WithSections, CellVariants, Row Click / Full Cell Hit Area, flex の列 + 日本語の文字だけの固定の幅の列, Flexible Column Width, Sticky Columns (左端固定), Drag & Drop (行の並べ替え), 固定列（オフセット自動計算）, 横スクロールの端の影, マウスのドラッグで横送り（dragScroll）, サーバーページング |
| ImageUploader | `@/components/patterns/admin/image-uploader` | — | Default, Empty |
| KebabMenu | `@/components/patterns/admin/kebab-menu` | — | Default, WithMetadata, LabelsAndHitArea |
| NotificationList | `@/components/patterns/admin/notification-list` | — | Vertical, Horizontal, Empty |
| SearchPanel | `@/components/patterns/admin/search-panel` | — | Default |
| StatusTabs | `@/components/patterns/admin/status-tabs` | — | Default |

### patterns/commerce/

| Component | Import | Variants | Stories |
|-----------|--------|----------|---------|
| BottomTabBar | `@/components/patterns/commerce/bottom-tab-bar` | — | Default, Pill — iOS 26 Liquid Glass, Pill — on light background, Liquid Glass — center action, Liquid Glass — labels visible, Liquid Glass — 5 items, Liquid Glass — over dark photo/gradient, Liquid Glass — light fallback, Liquid Glass — sliding selection (interactive), Liquid Glass — scroll edge effect, Floating position — left + FAB, Floating position — right + FAB, Keyboard behavior — hide, Pill の面を不透明にする（--Nav-Pill-*）, デスクトップ幅でも表示する（showOnDesktop） |
| FilterBar | `@/components/patterns/commerce/filter-bar` | — | Default, Interactive |
| ImageCarousel | `@/components/patterns/commerce/image-carousel` | — | Banner, Square, Video, AutoPlay |
| MobileTabBar | `@/components/patterns/commerce/mobile-tab-bar` | — | Default, With addAction (center CTA), floatingPosition=, ProductCustomization, WithBottomOffsetExtra, FixedItemHeight, HideWhileTyping |
| OrderSummary | `@/components/patterns/commerce/order-summary` | — | Default, Simple, FixedSafeArea |
| PriceDisplay | `@/components/patterns/commerce/price-display` | **size**: `sm`, `md`, `lg`, `xl` | Default, Sale, Range, AllSizes |
| ProductCard | `@/components/patterns/commerce/product-card` | — | Vertical, VerticalWithDiscount, VerticalWithCart, VerticalWithRanking, Horizontal, Grid |
| ProductCarousel | `@/components/patterns/commerce/product-carousel` | — | Default, WithRanking, WithCartButton, LargeCards |
| QuantitySelector | `@/components/patterns/commerce/quantity-selector` | — | Medium, Small, WithTrash, Disabled |
| RatingDisplay | `@/components/patterns/commerce/rating-display` | — | Default, AllSizes, ValueOnly |
| ReviewCard, StarRow | `@/components/patterns/commerce/review-card` | — | Default, LowRating, WithSummary |
| ReviewSummary | `@/components/patterns/commerce/review-summary` | — | Default, HighRating |

### patterns/shells/

| Component | Import | Variants | Stories |
|-----------|--------|----------|---------|
| AdminShell | `@/components/patterns/shells/admin-shell` | — | Default, WithoutHeader, MobileDrawer, SafeAreaTopOverlay, Overlay |
| AppShell | `@/components/patterns/shells/app-shell` | — | Default |
| MarketingShell | `@/components/patterns/shells/marketing-shell` | — | Default |

---

## よくある間違い

| 禁止（手書き） | 正しい書き方 |
|---|---|
| `<button className="...">` | `<Button variant="..." size="...">` |
| `<input className="...">` | `<Input>` |
| `<textarea className="...">` | `<Textarea>` |
| `<select>...</select>` | `<Select><SelectItem>` |
| `function SectionHeader()` をページ内で定義 | `import { SectionHeader }` |
| `function FormField()` をページ内で定義 | `import { FormField }` |
| `<div className="rounded-xl border p-4">` | `<Card><CardContent>` |
| `text-blue-500` 等 Tailwind 標準色 | `text-[var(--Brand-Primary)]` 等セマンティックトークン |
| `font-bold` 直書き | `typo-body-md-bold` 等 typo-* クラス |
| `FormField`（同名 2 種）をどちらか確認せず import | react-hook-form を使うフォームは `RhfFormField`（実体は `ui/form` の `FormField`）、単純な label+error 表示は `FormField`（`patterns/form-field`）。迷ったら後者 |

---

## 「DSにない」と誤解されやすいコンポーネント対応表

> **新規コンポーネントを提案・実装する前に必ずこの表を確認すること。**

| やりたいこと | 正しい使い方 | インポート |
|---|---|---|
| アイコンだけのボタン | `<Button size="icon">` / `"icon-sm"` / `"icon-lg"` | `Button` |
| リンク見た目のボタン | `<Button variant="link">` | `Button` |
| チェックボックス | `<Checkbox>` | `Checkbox` |
| ラジオボタン | `<RadioGroup><RadioGroupItem>` | `RadioGroup, RadioGroupItem` |
| Badge の色違い | `<Badge variant="success">` / `"destructive"` / `"warning"` / `"info"` | `Badge` |
| 空状態の表示 | `<EmptyState>` | `EmptyState` |
| 空状態の primary CTA | `<EmptyState actionLabel="追加する" actionLayout="content" />` | `EmptyState` |
| 数値カード | `<StatCard>` | `StatCard` |
| トースト通知 | `<Toaster>` + `useToast()` / `toast.success(...)` | `Toaster, useToast, toast` |
| スケルトン | `<Skeleton>` | `Skeleton` |
| 下部ナビゲーション | `<BottomTabBar>` | `BottomTabBar` |
| モバイル FAB | `<MobileFloatingActionButton label="追加する" />` | `MobileFloatingActionButton` |
| プログレスバー | `<Progress>` | `Progress` |
| フォームフィールド（label+error のみ、RHF 不要） | `<FormField>` | `FormField` |
| フォームフィールド（react-hook-form の Controller と統合） | `<RhfFormField control={form.control} name="..." render={...} />` | `RhfFormField`（`ui/form` の `FormField` を index.ts で別名 export したもの） |
| ケバブメニュー | `<KebabMenu>` | `KebabMenu` |
| detail/edit sheet のヘッダー | `<DetailSheetHeader trailing={<KebabMenu ... />} />` | `DetailSheetHeader` |
| Sheet footer の keyboard 対応 | `<KeyboardAwareSheetFooter behavior="hide">...` | `KeyboardAwareSheetFooter` |
| actionable な同期/未同期表示 | `<StatusActionBadge onClick={sync} ... />` | `StatusActionBadge` |
| モバイルヘッダーの status slot | `<MobileAppHeader status={...} compactStatus={...} />` | `MobileAppHeader` |
| モーダル（PC） | `<Dialog>` | `Dialog, DialogContent, ...` |
| ドロワー（モバイル） | `<Sheet side="bottom">` | `Sheet, SheetContent, ...` |
| PC/モバイル自動切替モーダル | `<ResponsiveDialog>` | `ResponsiveDialog, ...` |

---

## DS-first recipes（consumer 向け）

| 場面 | 使うもの | 避けるもの |
|---|---|---|
| 保存完了・接続復旧・同期開始など一時的な結果通知 | `toast.success(...)` / `toast.connectionRestored()` / `toast.retryStarted()` | page-level `<Banner variant="success">` |
| 2〜4択の状態切替 | `<PillToggle>` | `<Button>` を複数並べた独自 toggle |
| アイコンだけの操作 | `<Button size="icon" aria-label="...">` | `btn-icon` class / raw icon button |
| 空状態から作成へ誘導 | `<EmptyState actionLabel="追加する" actionLayout="content" />` | `action={<Button className="...">...` の画面別組み立て |
| detail/edit sheet の title + KebabMenu | `<DetailSheetHeader trailing={<KebabMenu ... />} />` | `<SheetHeader>` 内で negative margin / 独自 grid |
| Sheet 内の固定 CTA とキーボード | `<KeyboardAwareSheetFooter behavior="fixed|hide|scroll">` | `data-task-detail-actions` 等の画面別 CSS |
| header 内の同期状態を押せる UI にする | `<StatusActionBadge onClick={...} compact />` | clickable `<Badge>` wrapper |

やむを得ず DS primitive を使わない場合は、consumer 側に `ksk-ds-allow-custom-ui` コメントで理由を残すこと。
