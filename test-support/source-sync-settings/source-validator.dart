// Complete unchanged Source anonymous validator body, named for core-Dart execution.
String? validate(String? value) {
                          final uri = Uri.tryParse(value?.trim() ?? '');
                          if (uri == null ||
                              !['http', 'https'].contains(uri.scheme) ||
                              uri.host.isEmpty) {
                            return '请输入完整的 http:// 或 https:// 地址';
                          }
                          return null;
}
