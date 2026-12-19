import Svg, { ClipPath, Defs, G, Path, Rect } from 'react-native-svg';

export interface KaBookMarkProps {
  size?: number;
}

export function KaBookMark({ size = 40 }: KaBookMarkProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 36 36" fill="none">
      <Defs>
        <ClipPath id="kbClip">
          <Rect width="36" height="36" rx="9" fill="#FFFFFF" />
        </ClipPath>
      </Defs>
      <G clipPath="url(#kbClip)">
        <Path d="M36 0H0V36H36V0Z" fill="#1F6B4A" />
        <Path
          d="M24.7324 12.3504C23.573 10.9687 22.0166 9.97719 20.2744 9.51039C18.5322 9.04359 16.6885 9.1241 14.9936 9.74101C13.2987 10.3579 11.8346 11.4813 10.8001 12.9588C9.76556 14.4363 9.21064 16.1963 9.21064 18C9.21064 19.8037 9.76556 21.5637 10.8001 23.0412C11.8346 24.5187 13.2987 25.6421 14.9936 26.259C16.6885 26.8759 18.5322 26.9564 20.2744 26.4896C22.0166 26.0228 23.573 25.0313 24.7324 23.6496"
          stroke="#F2A93B"
          strokeWidth="5.27344"
        />
        <Path
          d="M19.3359 6.1875H16.6641V29.8125H19.3359V6.1875Z"
          fill="#F6F0E4"
        />
      </G>
    </Svg>
  );
}
