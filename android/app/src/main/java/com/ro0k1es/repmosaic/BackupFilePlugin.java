package com.ro0k1es.repmosaic;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.provider.DocumentsContract;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "BackupFile")
public class BackupFilePlugin extends Plugin {
    @PluginMethod
    public void save(PluginCall call) {
        String name = call.getString("name");
        String json = call.getString("json");
        if (name == null || json == null) {
            call.reject("Missing backup filename or data");
            return;
        }

        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/json")
            .putExtra(Intent.EXTRA_TITLE, name);
        try {
            startActivityForResult(call, intent, "saveSelectedFile");
        } catch (ActivityNotFoundException ex) {
            call.reject("No system file picker available");
        }
    }

    @ActivityCallback
    private void saveSelectedFile(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() == Activity.RESULT_CANCELED) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }

        Intent data = result.getData();
        Uri uri = data == null ? null : data.getData();
        String json = call.getString("json");
        if (result.getResultCode() != Activity.RESULT_OK || uri == null || json == null) {
            call.reject("No backup destination or data available");
            return;
        }

        var resolver = getContext().getContentResolver();
        try (OutputStream output = resolver.openOutputStream(uri, "wt")) {
            if (output == null) throw new IOException("Unable to open backup file");
            output.write(json.getBytes(StandardCharsets.UTF_8));
        } catch (IOException | RuntimeException ex) {
            try {
                DocumentsContract.deleteDocument(resolver, uri);
            } catch (IOException | RuntimeException ignored) {
                // Some providers do not allow deleting an incomplete document.
            }
            call.reject("Unable to write backup file");
            return;
        }
        call.resolve(new JSObject().put("saved", true));
    }
}
