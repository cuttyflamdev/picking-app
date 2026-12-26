import Image from "next/image";

interface ProductImageProps {
  url: string | null;
}

export default function ProductImage({ url }: ProductImageProps) {
  // Covers both null and an empty text ("").
  if (!url) {
    return <div className="product-image no-image">No image</div>;
  }

  // alt is empty because the product's name is right next to the picture.
  return (
    <Image
      className="product-image"
      src={url}
      alt=""
      width={72}
      height={72}
      unoptimized
    />
  );
}
