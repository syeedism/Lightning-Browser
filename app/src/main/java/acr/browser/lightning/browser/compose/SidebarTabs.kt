package acr.browser.lightning.browser.compose

import acr.browser.lightning.BrowserUiEvent
import acr.browser.lightning.R
import acr.browser.lightning.browser.BrowserComposeState
import acr.browser.lightning.browser.BrowserPresenter
import acr.browser.lightning.browser.BrowserViewState
import acr.browser.lightning.browser.compose.sheets.BookmarksBottomSheet
import acr.browser.lightning.browser.menu.MenuSelection
import acr.browser.lightning.browser.tab.TabModel
import acr.browser.lightning.browser.tab.TabViewState
import acr.browser.lightning.compose.imeInsetsPadding
import acr.browser.lightning.search.SuggestionsModel
import android.widget.FrameLayout
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.VerticalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.zIndex
import kotlinx.coroutines.flow.StateFlow

private val CollapsedSidebarWidth = 56.dp
private val ExpandedSidebarWidth = 264.dp
private val WideLayoutMinWidth = 600.dp

/**
 * A browser layout with a vertical tab sidebar docked to the start of the screen. The sidebar can
 * be collapsed to a narrow strip of tab icons, or expanded to show tab titles. On narrow screens
 * the expanded sidebar floats over the page, on wide screens it pushes the page over.
 */
@Composable
fun SidebarTabs(
    useBlackStatusBarStateFlow: StateFlow<Boolean?>,
    frameLayout: FrameLayout,
    browserViewState: BrowserComposeState,
    presenter: BrowserPresenter,
    suggestionsModel: SuggestionsModel,
    snackbarHostState: SnackbarHostState,
    lazyListState: LazyListState,
) {
    if (browserViewState.scrollToTab != -1) {
        LaunchedEffect(browserViewState.scrollToTab) {
            lazyListState.scrollToItem(browserViewState.scrollToTab)
            presenter.onEvent(BrowserUiEvent.TabScroll)
        }
    }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) }
    ) { innerPadding ->
        BrowserStatusBar(
            browserComposeState = browserViewState,
            useBlackStatusBarStateFlow = useBlackStatusBarStateFlow,
        )
        BoxWithConstraints(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            val isWide = maxWidth >= WideLayoutMinWidth
            val isExpanded = browserViewState.isSidebarExpanded
            val sidebarWidth by animateDpAsState(
                targetValue = if (isExpanded) ExpandedSidebarWidth else CollapsedSidebarWidth,
                label = "sidebarWidth"
            )
            val contentStart = if (isWide) sidebarWidth else CollapsedSidebarWidth

            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(start = contentStart)
            ) {
                val heightDp = remember { 56.dp }
                val height = with(LocalDensity.current) {
                    remember { heightDp.roundToPx() }
                }

                BookmarksBottomSheet(browserViewState, presenter)
                if (browserViewState.toolbarVisibility == BrowserViewState.ToolbarVisibility.FIXED) {
                    TopTabNavigationBar(
                        height = heightDp,
                        offset = remember { mutableIntStateOf(0) },
                        browserViewState = browserViewState,
                        presenter = presenter,
                        suggestionsModel = suggestionsModel
                    )
                    BrowserFindInPage(browserViewState, presenter)
                    AndroidView(
                        factory = { frameLayout },
                        modifier = Modifier
                            .imeInsetsPadding(innerPadding = innerPadding)
                            .fillMaxSize()
                            .background(MaterialTheme.colorScheme.surfaceDim)
                            .weight(1f, false),
                    )
                } else {
                    val currentOffset = remember { mutableIntStateOf(0) }
                    AnimateMutableOffset(
                        shouldShow = browserViewState.toolbarVisibility == BrowserViewState.ToolbarVisibility.SHOW,
                        mutableOffset = currentOffset,
                        maxOffset = height
                    )
                    Box(modifier = Modifier.weight(1f, false)) {
                        AnimatableTabContainer(
                            offsetDp = heightDp,
                            frameLayout = frameLayout,
                            fixedOffset = height,
                            mutableOffset = currentOffset,
                            innerPadding = innerPadding,
                        )
                        Column {
                            TopTabNavigationBar(
                                heightDp,
                                currentOffset,
                                browserViewState,
                                presenter,
                                suggestionsModel
                            )
                            BrowserFindInPage(browserViewState, presenter)
                        }
                    }
                }
                BrowserDialogs(browserViewState, presenter)
            }

            if (!isWide && isExpanded) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .zIndex(1f)
                        .background(Color.Black.copy(alpha = 0.32f))
                        .clickable(
                            interactionSource = remember { MutableInteractionSource() },
                            indication = null,
                            onClick = { presenter.onEvent(BrowserUiEvent.SidebarToggleClick) }
                        )
                )
            }

            VerticalTabSidebar(
                modifier = Modifier.zIndex(2f),
                width = sidebarWidth,
                isExpanded = isExpanded,
                browserViewState = browserViewState,
                presenter = presenter,
                lazyListState = lazyListState,
            )
        }
    }
}

@Composable
private fun VerticalTabSidebar(
    modifier: Modifier,
    width: Dp,
    isExpanded: Boolean,
    browserViewState: BrowserComposeState,
    presenter: BrowserPresenter,
    lazyListState: LazyListState,
) {
    Row(
        modifier = modifier
            .width(width)
            .fillMaxHeight()
            .background(MaterialTheme.colorScheme.surfaceContainer)
    ) {
        Column(
            modifier = Modifier
                .weight(1f)
                .fillMaxHeight()
        ) {
            Row(
                modifier = Modifier
                    .height(56.dp)
                    .fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(
                    modifier = Modifier.size(56.dp),
                    onClick = { presenter.onEvent(BrowserUiEvent.SidebarToggleClick) }
                ) {
                    Icon(
                        painter = painterResource(
                            if (isExpanded) R.drawable.ic_sidebar_collapse else R.drawable.ic_sidebar_expand
                        ),
                        contentDescription = stringResource(
                            if (isExpanded) R.string.sidebar_collapse else R.string.sidebar_expand
                        )
                    )
                }
                if (isExpanded) {
                    Text(
                        modifier = Modifier.weight(1f),
                        text = stringResource(R.string.tabs),
                        style = MaterialTheme.typography.titleMedium,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    IconButton(onClick = { presenter.onEvent(BrowserUiEvent.TabMenuClick) }) {
                        Icon(
                            painter = painterResource(R.drawable.ic_action_tabs),
                            contentDescription = stringResource(R.string.tabs)
                        )
                    }
                }
            }
            HorizontalDivider()
            LazyColumn(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
                state = lazyListState
            ) {
                itemsIndexed(
                    items = browserViewState.tabs,
                    key = { _, item -> item.id },
                    contentType = { _, item -> item.isSelected },
                ) { index, tab ->
                    SidebarTabRow(
                        modifier = Modifier.animateItem(fadeInSpec = null, fadeOutSpec = null),
                        tab = tab,
                        isExpanded = isExpanded,
                        onClick = { presenter.onEvent(BrowserUiEvent.TabClick(index)) },
                        onLongClick = { presenter.onEvent(BrowserUiEvent.TabLongClick(index)) },
                        onClose = { presenter.onEvent(BrowserUiEvent.TabClose(index)) },
                    )
                }
            }
            HorizontalDivider()
            SidebarAction(
                iconRes = R.drawable.ic_action_plus,
                label = stringResource(R.string.action_new_tab),
                isExpanded = isExpanded,
                onClick = { presenter.onEvent(BrowserUiEvent.NewTabClick) }
            )
            SidebarAction(
                iconRes = R.drawable.ic_bookmark,
                label = stringResource(R.string.action_bookmarks),
                isExpanded = isExpanded,
                onClick = { presenter.onEvent(BrowserUiEvent.MenuClick(MenuSelection.BOOKMARKS)) }
            )
        }
        VerticalDivider()
    }
}

@Composable
private fun SidebarTabRow(
    modifier: Modifier,
    tab: TabViewState,
    isExpanded: Boolean,
    onClick: () -> Unit,
    onLongClick: () -> Unit,
    onClose: () -> Unit,
) {
    val background = if (tab.isSelected) {
        MaterialTheme.colorScheme.secondaryContainer
    } else {
        Color.Transparent
    }
    Row(
        modifier = modifier
            .fillMaxWidth()
            .height(48.dp)
            .padding(horizontal = 4.dp, vertical = 2.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(background)
            .combinedClickable(onClick = onClick, onLongClick = onLongClick),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier.size(width = 44.dp, height = 44.dp),
            contentAlignment = Alignment.Center
        ) {
            when (val icon = tab.icon) {
                TabModel.Favicon.Frozen -> Icon(
                    modifier = Modifier.size(20.dp),
                    tint = MaterialTheme.colorScheme.onSurface,
                    painter = painterResource(R.drawable.ic_frozen),
                    contentDescription = tab.title
                )

                is TabModel.Favicon.Icon -> Image(
                    modifier = Modifier.size(20.dp),
                    bitmap = icon.bitmap,
                    contentDescription = tab.title
                )

                TabModel.Favicon.None -> Icon(
                    modifier = Modifier.size(20.dp),
                    tint = MaterialTheme.colorScheme.onSurface,
                    painter = painterResource(R.drawable.ic_webpage),
                    contentDescription = tab.title
                )
            }
        }
        if (isExpanded) {
            Text(
                modifier = Modifier.weight(1f),
                style = MaterialTheme.typography.bodyMedium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                fontWeight = if (tab.isSelected) FontWeight.Bold else null,
                text = tab.title
            )
            IconButton(
                modifier = Modifier.size(40.dp),
                onClick = onClose
            ) {
                Icon(
                    modifier = Modifier.size(18.dp),
                    painter = painterResource(R.drawable.ic_action_delete),
                    contentDescription = stringResource(R.string.close_tab)
                )
            }
        }
    }
}

@Composable
private fun SidebarAction(
    iconRes: Int,
    label: String,
    isExpanded: Boolean,
    onClick: () -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .height(48.dp)
            .clickable(onClick = onClick),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier.size(width = 56.dp, height = 48.dp),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                modifier = Modifier.size(22.dp),
                painter = painterResource(iconRes),
                contentDescription = label
            )
        }
        if (isExpanded) {
            Text(
                text = label,
                style = MaterialTheme.typography.bodyMedium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}
