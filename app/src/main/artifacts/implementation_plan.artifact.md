# Implementation Plan - Fix Remaining Warnings and Minor Code Cleanups

Fix remaining IDE warnings and minor code issues across ViewModels and Screens to ensure a clean and optimized codebase.

## User Review Required

> [!NOTE]
> Most changes are minor stylistic or optimization fixes (trailing commas, unused code, deprecated icons). No functional changes are expected, but cleaning up unused code will make the project more maintainable.

## Proposed Changes

### ViewModels
#### [MODIFY] [ClinicianViewModel.kt](file:///C:/Users/lkant/OneDrive/lakshmikanth/Desktop/finalapp/app/src/main/java/com/neurosync/app/presentation/clinician/ClinicianViewModel.kt)
- Remove unused properties: `getAlertsUseCase`, `markAlertReadUseCase`.
- Fix missing trailing commas and named boolean arguments.

#### [MODIFY] [MonitoringViewModel.kt](file:///C:/Users/lkant/OneDrive/lakshmikanth/Desktop/finalapp/app/src/main/java/com/neurosync/app/presentation/monitoring/MonitoringViewModel.kt)
- Remove unused property: `vitalsHistory`.
- Fix `@ApplicationContext` use-site target.
- Convert `delay(600)` to `delay(600.milliseconds)`.
- Infer type arguments where possible.
- Fix missing trailing commas and named boolean arguments.
- Add clarifying parentheses to math expressions.

#### [MODIFY] [PatientViewModel.kt](file:///C:/Users/lkant/OneDrive/lakshmikanth/Desktop/finalapp/app/src/main/java/com/neurosync/app/presentation/patient/PatientViewModel.kt)
- Remove unused property: `predictionHistory` and function `updateDigitalTwin`.
- Fix unnecessary safe call.
- Fix missing trailing commas and named boolean arguments.

### Screens
#### [MODIFY] [LoginScreen.kt](file:///C:/Users/lkant/OneDrive/lakshmikanth/Desktop/finalapp/app/src/main/java/com/neurosync/app/presentation/auth/LoginScreen.kt)
- Remove unused imports.
- Use `Icons.AutoMirrored.Filled.Login`.
- Fix missing trailing commas and add clarifying parentheses.

#### [MODIFY] [RegisterScreen.kt](file:///C:/Users/lkant/OneDrive/lakshmikanth/Desktop/finalapp/app/src/main/java/com/neurosync/app/presentation/auth/RegisterScreen.kt)
- Remove unused imports.
- Use `Icons.AutoMirrored.Filled.ArrowBack` and `Icons.AutoMirrored.Filled.ArrowForward`.
- Use `mutableIntStateOf`.
- Fix missing trailing commas and add clarifying parentheses.

#### [MODIFY] [VitalsInputScreen.kt](file:///C:/Users/lkant/OneDrive/lakshmikanth/Desktop/finalapp/app/src/main/java/com/neurosync/app/presentation/monitoring/VitalsInputScreen.kt)
- Use `Icons.AutoMirrored.Filled.ArrowBack` and `Icons.AutoMirrored.Filled.Notes`.
- Fix missing trailing commas and add clarifying parentheses.
- Convert range check and optimize `when` expression.

## Verification Plan

### Automated Tests
- Run `app:assembleDebug` (if file locking issues persist, I will verify via IDE analysis).
- Verify each file using `analyze_file` after changes.

### Manual Verification
- None required for these stylistic/optimization changes.
