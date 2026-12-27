import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/widgets/ui.dart';

const _minAge = 13;

/// `07.03.1995` → `1995-03-07`; null when it is not a real day.
String? isoBirthDate(String input) {
  final match = RegExp(r'^(\d{2})\.(\d{2})\.(\d{4})$').firstMatch(input.trim());
  if (match == null) return null;
  final day = int.parse(match[1]!), month = int.parse(match[2]!), year = int.parse(match[3]!);
  final date = DateTime.utc(year, month, day);
  if (year < 1900 || date.month != month || date.day != day) return null;
  return '${match[3]}-${match[2]}-${match[1]}';
}

/// The server decides (`birthDateService`); this only tells a visitor early,
/// before a code is sent.
String? birthDateProblem(String input, {DateTime? now}) {
  if (input.trim().isEmpty) return 'Doğum tarihini gir.';
  final iso = isoBirthDate(input);
  // Türkiye has no daylight saving time: UTC+3 all year.
  final today = (now ?? DateTime.now()).toUtc().add(const Duration(hours: 3));
  if (iso == null || iso.compareTo(today.toIso8601String().substring(0, 10)) > 0) return 'Geçerli bir doğum tarihi gir.';
  final limit = '${today.year - _minAge}${today.toIso8601String().substring(4, 10)}';
  return iso.compareTo(limit) > 0 ? 'Betik’e kayıt olmak için en az $_minAge yaşında olmalısın.' : null;
}

/// Puts the dots in while typing: `07031995` → `07.03.1995`.
class _BirthDateFormatter extends TextInputFormatter {
  @override
  TextEditingValue formatEditUpdate(TextEditingValue oldValue, TextEditingValue newValue) {
    var digits = newValue.text.replaceAll(RegExp(r'\D'), '');
    if (digits.length > 8) digits = digits.substring(0, 8);
    final text = [
      digits.substring(0, digits.length.clamp(0, 2)),
      if (digits.length > 2) digits.substring(2, digits.length.clamp(2, 4)),
      if (digits.length > 4) digits.substring(4),
    ].join('.');
    return TextEditingValue(
      text: text,
      selection: TextSelection.collapsed(offset: text.length),
    );
  }
}

class BirthDateField extends StatelessWidget {
  const BirthDateField({super.key, required this.controller, this.onSubmitted});
  final TextEditingController controller;
  final VoidCallback? onSubmitted;

  @override
  Widget build(BuildContext context) => LabeledField(
    label: 'Doğum tarihin',
    required: true,
    hint: 'Yalnızca sen görürsün. Profilinde yer almaz.',
    child: TextFormField(
      controller: controller,
      keyboardType: TextInputType.number,
      autofillHints: const [AutofillHints.birthday],
      inputFormatters: [_BirthDateFormatter()],
      decoration: const InputDecoration(hintText: 'GG.AA.YYYY'),
      onFieldSubmitted: onSubmitted == null ? null : (_) => onSubmitted!(),
      validator: (value) => birthDateProblem(value ?? ''),
    ),
  );
}
