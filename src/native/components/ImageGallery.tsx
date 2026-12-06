import React, { useState } from "react"
import {
  Dimensions,
  FlatList,
  Image,
  Modal,
  Pressable,
  View,
  Text as RNText,
  type ImageSourcePropType,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { resolveTypo } from "../typography"
import { ToastOutlet } from "./Toast"

export interface ImageGalleryProps {
  images: ImageSourcePropType[]
  initialIndex?: number
  thumbnailSize?: number
}

export function ImageGallery({ images, initialIndex = 0, thumbnailSize = 80 }: ImageGalleryProps) {
  const { theme, scales } = useTheme()
  const [viewer, setViewer] = useState<{ open: boolean; index: number }>({ open: false, index: initialIndex })
  const screenWidth = Dimensions.get("window").width

  return (
    <>
      <FlatList
        data={images}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: scales.spacing.scale[2] }}
        keyExtractor={(_, i) => String(i)}
        renderItem={({ item, index }) => (
          <Pressable
            onPress={() => setViewer({ open: true, index })}
            // 中身は画像だけなので、role と名前（何番目の画像か）を部品が持つ。無いと名前の無い要素として読まれる
            accessibilityRole="button"
            accessibilityLabel={`${images.length} 枚中 ${index + 1} 枚目の画像を拡大`}
          >
            <Image
              source={item}
              style={{
                width: thumbnailSize,
                height: thumbnailSize,
                borderRadius: scales.borderRadius.md,
                backgroundColor: theme.surface.tertiary,
              }}
            />
          </Pressable>
        )}
      />
      <Modal
        visible={viewer.open}
        transparent
        animationType="fade"
        onRequestClose={() => setViewer({ ...viewer, open: false })}
      >
        <View style={{ flex: 1, backgroundColor: theme.surface.inverse }}>
          <Pressable
            onPress={() => setViewer({ ...viewer, open: false })}
            // 中身は「×」の文字だけなので、role と名前を部品が持つ（無いと「×」としか読まれない。SearchBar #872 と同じ）
            accessibilityRole="button"
            accessibilityLabel="閉じる"
            style={{ position: "absolute", top: 48, right: 16, zIndex: 1, padding: 8 }}
          >
            <RNText style={[resolveTypo("heading.lg"), { color: theme.text["on-inverse"] }]}>×</RNText>
          </Pressable>
          <FlatList
            data={images}
            horizontal
            pagingEnabled
            initialScrollIndex={viewer.index}
            getItemLayout={(_, idx) => ({
              length: screenWidth,
              offset: screenWidth * idx,
              index: idx,
            })}
            keyExtractor={(_, i) => String(i)}
            onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
              const i = Math.round(e.nativeEvent.contentOffset.x / screenWidth)
              if (i !== viewer.index) setViewer((v) => ({ ...v, index: i }))
            }}
            scrollEventThrottle={32}
            renderItem={({ item }) => (
              <View style={{ width: screenWidth, alignItems: "center", justifyContent: "center" }}>
                <Image
                  source={item}
                  resizeMode="contain"
                  style={{ width: screenWidth, height: "100%" }}
                />
              </View>
            )}
          />
          <View
            style={{
              position: "absolute",
              bottom: 32,
              left: 0,
              right: 0,
              alignItems: "center",
            }}
          >
            <RNText style={[resolveTypo("label.md"), { color: theme.text["on-inverse"] }]}>
              {viewer.index + 1} / {images.length}
            </RNText>
          </View>
        </View>
        {/* 開いている間の通知をこの Modal の最前面に描く（issue #820） */}
        <ToastOutlet active={viewer.open} />
      </Modal>
    </>
  )
}
