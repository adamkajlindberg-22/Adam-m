import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import type { OwnPicture } from "@ljuset/domain";
import { localName, type Attached } from "../offline/queue";
import { keepFile, keepPhoto } from "./files";

export interface Taken {
  picture: OwnPicture;
  file: Attached;
}
const keep = async (uri: string, use: Attached["use"]): Promise<Taken> => {
  const name = localName();
  const { uri: kept, type, width, height } = await keepPhoto(uri, name);
  return { picture: { file: name, width, height }, file: { name, uri: kept, use, type } };
};
/** `denied` when the client has said no to the camera. */
export async function photograph(use: Attached["use"]): Promise<Taken[] | "denied"> {
  const { granted } = await ImagePicker.requestCameraPermissionsAsync();
  if (!granted) return "denied";
  const { assets } = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 1, exif: false });
  return Promise.all((assets ?? []).map((a) => keep(a.uri, use)));
}
/** The phone shows its own library and hands over only what is picked, so nobody has to be asked for leave. */
export async function pickPhotos(use: Attached["use"], many = true): Promise<Taken[]> {
  const { assets } = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: many, selectionLimit: many ? 10 : 1, quality: 1, exif: false });
  return Promise.all((assets ?? []).map((a) => keep(a.uri, use)));
}
export async function pickPdf(): Promise<Attached | undefined> {
  const { assets } = await DocumentPicker.getDocumentAsync({ type: "application/pdf", copyToCacheDirectory: true });
  const one = assets?.[0];
  if (!one) return undefined;
  const name = localName();
  return { name, use: "receipt", ...(await keepFile(one.uri, name)) };
}
