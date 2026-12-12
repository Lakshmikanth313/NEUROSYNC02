package com.neurosync.app.utils;

import android.content.ContentValues;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.pdf.PdfDocument;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;

import androidx.core.content.FileProvider;

import com.neurosync.app.data.supabase.SupabaseModels;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.List;

public final class DoctorReportPdfExporter {

    public interface Callback {
        void onSuccess(Uri uri);
        void onError(Exception error);
    }

    private DoctorReportPdfExporter() {}

    public static void export(Context context,
                              List<SupabaseModels.DoctorReportResponse> reports,
                              Callback callback) {
        try {
            PdfDocument document = new PdfDocument();
            Paint paint = new Paint();
            paint.setTextSize(12f);
            paint.setAntiAlias(true);
            int pageWidth = 595;
            int pageHeight = 842;
            int margin = 36;
            int y = margin;
            PdfDocument.PageInfo pageInfo =
                    new PdfDocument.PageInfo.Builder(
                            pageWidth, pageHeight, 1).create();
            PdfDocument.Page page = document.startPage(pageInfo);
            Canvas canvas = page.getCanvas();
            paint.setTextSize(20f);
            canvas.drawText("NeuroSync Doctor Reports", margin, y, paint);
            y += 34;
            paint.setTextSize(12f);

            if (reports.isEmpty()) {
                canvas.drawText("No doctor reports have been uploaded.",
                        margin, y, paint);
            } else {
                for (SupabaseModels.DoctorReportResponse report : reports) {
                    if (y > pageHeight - 120) {
                        document.finishPage(page);
                        pageInfo = new PdfDocument.PageInfo.Builder(
                                pageWidth,
                                pageHeight,
                                document.getPages().size() + 1
                        ).create();
                        page = document.startPage(pageInfo);
                        canvas = page.getCanvas();
                        y = margin;
                    }
                    canvas.drawText(
                            "Doctor: "
                                    + (report.doctorName == null
                                    ? "Not specified"
                                    : report.doctorName),
                            margin,
                            y,
                            paint);
                    y += 18;
                    canvas.drawText(
                            "Report date: "
                                    + (report.reportDate == null
                                    ? "Not specified"
                                    : report.reportDate),
                            margin,
                            y,
                            paint);
                    y += 18;
                    canvas.drawText(
                            "Status: "
                                    + (report.verified
                                    ? "Reviewed and confirmed"
                                    : "Manual entry required"),
                            margin,
                            y,
                            paint);
                    y += 18;
                    if (report.extractedValues != null) {
                        canvas.drawText(
                                "Values: " + report.extractedValues.toString(),
                                margin,
                                y,
                                paint);
                        y += 18;
                    }
                    y += 14;
                }
            }
            document.finishPage(page);

            String fileName = "neurosync-doctor-reports-"
                    + System.currentTimeMillis() + ".pdf";
            Uri uri = writePdf(context, document, fileName);
            document.close();
            callback.onSuccess(uri);
        } catch (Exception error) {
            callback.onError(error);
        }
    }

    private static Uri writePdf(Context context,
                                PdfDocument document,
                                String fileName) throws IOException {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, fileName);
            values.put(MediaStore.Downloads.MIME_TYPE, "application/pdf");
            values.put(
                    MediaStore.Downloads.RELATIVE_PATH,
                    Environment.DIRECTORY_DOWNLOADS + "/NeuroSync");
            Uri uri = context.getContentResolver().insert(
                    MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) {
                throw new IOException("Downloads could not create the PDF.");
            }
            try (OutputStream output =
                         context.getContentResolver().openOutputStream(uri, "w")) {
                if (output == null) {
                    throw new IOException("Downloads could not open the PDF.");
                }
                document.writeTo(output);
                return uri;
            } catch (Exception error) {
                context.getContentResolver().delete(uri, null, null);
                throw error;
            }
        }

        File folder = context.getExternalFilesDir(
                Environment.DIRECTORY_DOWNLOADS);
        if (folder == null) {
            throw new IOException("Downloads storage is unavailable.");
        }
        File neuroSyncFolder = new File(folder, "NeuroSync");
        if (!neuroSyncFolder.exists() && !neuroSyncFolder.mkdirs()) {
            throw new IOException("Could not create the PDF folder.");
        }
        File file = new File(neuroSyncFolder, fileName);
        try (FileOutputStream output = new FileOutputStream(file)) {
            document.writeTo(output);
        }
        return FileProvider.getUriForFile(
                context,
                context.getPackageName() + ".fileprovider",
                file
        );
    }
}
