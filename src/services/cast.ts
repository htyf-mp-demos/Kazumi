/** TODO(htyf-native): UDP/SSDP 自动发现与 iOS 本地网络权限需宿主接入；当前手动 URL，见 docs/htyf-migration-gaps.md。 */
import { DOMParser } from '@xmldom/xmldom';
import URLParse from 'url-parse';
const escapeXml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
/** 无 UDP 发现能力时的相近方案：用户提供设备描述 URL，通过标准 UPnP HTTP 控制投屏。 */
export async function castToDevice(descriptionUrl: string, videoUrl: string, title = '') {
  const device = URLParse(descriptionUrl);
  if (!/^https?:$/.test(device.protocol) || !device.hostname) {
    throw new Error('请输入 HTTP(S) 设备描述地址');
  }
  if (!/^https?:\/\//i.test(videoUrl)) {
    throw new Error('本地离线文件无法通过此方式投屏');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(descriptionUrl, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`读取设备失败 HTTP ${response.status}`);
    }
    const doc = new DOMParser().parseFromString(
      await response.text(),
      'text/xml',
    );
    const services = Array.from(doc.getElementsByTagName('service'));
    const service = services.find(s =>
      s
        .getElementsByTagName('serviceType')[0]
        ?.textContent?.includes(':AVTransport:'),
    );
    if (!service) {
      throw new Error('此设备未提供 AVTransport 播放服务');
    }
    const type =
      service.getElementsByTagName('serviceType')[0]?.textContent ?? '';
    const path =
      service.getElementsByTagName('controlURL')[0]?.textContent?.trim() ?? '';
    if (!path) throw new Error('此设备未提供播放控制地址');
    const descriptionBase = response.url || descriptionUrl;
    const root = doc.getElementsByTagName('URLBase')[0]?.textContent?.trim();
    // React Native's URL appends relative paths to the complete filename.
    // Resolve against the final document URL (or its advertised URLBase).
    const base = root ? URLParse(root, descriptionBase).toString() : descriptionBase;
    const controlUrl = URLParse(path, base);
    if (!/^https?:$/.test(controlUrl.protocol) || !controlUrl.hostname)
      throw new Error('设备播放控制地址无效');
    const control = controlUrl.toString();
    async function action(name: string, args: Record<string, string>) {
      const body = `<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:${name} xmlns:u="${escapeXml(type)}">${Object.entries(
        args,
      )
        .map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`)
        .join('')}</u:${name}></s:Body></s:Envelope>`;
      const r = await fetch(control, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'text/xml; charset="utf-8"',
          SOAPACTION: `"${type}#${name}"`,
        },
        body,
      });
      if (!r.ok) {
        throw new Error(`设备播放控制失败 HTTP ${r.status}`);
      }
    }
    // The receiver reads the media title from DIDL-Lite embedded in SOAP.
    const metadata = title
      ? `<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/"><item id="0" parentID="-1" restricted="1"><dc:title>${escapeXml(title)}</dc:title><upnp:class>object.item.videoItem</upnp:class><res protocolInfo="http-get:*:*:*">${escapeXml(videoUrl)}</res></item></DIDL-Lite>`
      : '';
    await action('SetAVTransportURI', {
      InstanceID: '0',
      CurrentURI: videoUrl,
      CurrentURIMetaData: metadata,
    });
    await action('Play', { InstanceID: '0', Speed: '1' });
    return (
      doc.getElementsByTagName('friendlyName')[0]?.textContent || '远程设备'
    );
  } finally {
    clearTimeout(timer);
  }
}
