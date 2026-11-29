package com.chaiapp

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.facebook.react.common.assets.ReactFontManager

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          add(NativePdfPackage())
          add(LocationPackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    // fontFamily: 'Noto Sans' + any fontWeight (400-700) resolves to res/font/noto_sans.xml
    ReactFontManager.getInstance().addCustomFont(this, "Noto Sans", R.font.noto_sans)
    loadReactNative(this)
  }
}

